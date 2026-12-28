import ExpoModulesCore
import Network
import Security

public final class TvSocketModule: Module {
  private final class Certificate {
    var fingerprint = ""
    var rejected = false
    var leaf: SecCertificate?

    var name: String {
      var name: CFString?
      if let leaf { SecCertificateCopyCommonName(leaf, &name) }
      return name as String? ?? ""
    }
  }

  private final class Link {
    let connection: NWConnection
    let certificate: Certificate
    let framed: Bool
    var buffer: [UInt8] = []

    init(_ connection: NWConnection, _ certificate: Certificate, framed: Bool) {
      self.connection = connection
      self.certificate = certificate
      self.framed = framed
    }

    func nextFrame() -> [UInt8]? {
      var length = 0
      for (index, byte) in buffer.prefix(4).enumerated() {
        length |= Int(byte & 0x7f) << (7 * index)
        guard byte < 0x80 else { continue }
        let end = index + 1 + length
        guard buffer.count >= end else { return nil }
        let frame = Array(buffer[(index + 1)..<end])
        buffer.removeFirst(end)
        return frame
      }
      return nil
    }
  }

  private static let maximumSize = 1 << 20

  private let queue = DispatchQueue(label: "controlrunner.tvsocket")
  private var links: [Int: Link] = [:]
  private var servers: [String: TvHttps] = [:]
  private lazy var identity = ClientIdentity.load()

  public func definition() -> ModuleDefinition {
    Name("TvSocket")
    Events("open", "message", "close")

    OnCreate {
      self.queue.async { _ = self.identity }
    }

    Function("open") { (id: Int, address: String, pin: String?) in
      self.queue.async { self.open(id, address, pin) }
    }

    Function("send") { (id: Int, text: String) in
      self.queue.async { self.send(id, text) }
    }

    Function("proof") { (id: Int, code: String) -> String in
      self.queue.sync { self.proof(id, code) }
    }

    Function("close") { (id: Int) in
      self.queue.async { self.links.removeValue(forKey: id)?.connection.cancel() }
    }

    Function("wake") { (host: String, macs: [String]) in
      self.queue.async { WakeSignal.send(to: host, macs: macs, queue: self.queue) }
    }

    AsyncFunction("request") { (address: String, options: TvRequestOptions, promise: Promise) in
      self.queue.async { self.request(address, options, promise) }
    }

    OnDestroy {
      self.queue.async {
        self.servers.values.forEach { $0.close() }
        self.servers.removeAll()
        self.links.values.forEach { $0.connection.cancel() }
        self.links.removeAll()
      }
    }
  }

  private func request(_ address: String, _ options: TvRequestOptions, _ promise: Promise) {
    guard let url = URL(string: address), url.scheme == "https", let host = url.host else {
      promise.resolve(["failure": "unreachable"])
      return
    }
    let key = "\(host):\(url.port ?? 443)|\(options.pin ?? "")"
    let server = servers[key] ?? TvHttps(pin: options.pin, queue: queue)
    servers[key] = server
    server.send(url, options) { [weak self] reply in
      if reply["failure"] != nil, self?.servers[key] === server {
        self?.servers.removeValue(forKey: key)
        server.close()
      }
      promise.resolve(reply)
    }
  }

  private func open(_ id: Int, _ address: String, _ pin: String?) {
    let certificate = Certificate()
    guard let url = URL(string: address), let connection = connection(url, certificate, pin) else {
      sendEvent("close", ["id": id, "untrusted": false, "refused": false])
      return
    }
    let link = Link(connection, certificate, framed: url.scheme == "tls")
    links[id] = link
    connection.stateUpdateHandler = { [weak self] state in
      guard let self, self.links[id] != nil else { return }
      switch state {
      case .ready:
        self.sendEvent(
          "open",
          ["id": id, "fingerprint": certificate.fingerprint, "name": certificate.name])
        if link.framed { self.receiveFrames(id, link) } else { self.receive(id, connection) }
      case .waiting(let error), .failed(let error):
        self.finish(id, error)
      default:
        break
      }
    }
    connection.start(queue: queue)
  }

  private func connection(_ url: URL, _ certificate: Certificate, _ pin: String?) -> NWConnection? {
    if url.scheme == "tls" {
      guard
        let host = url.host,
        let port = url.port.flatMap(UInt16.init(exactly:)).flatMap(NWEndpoint.Port.init(rawValue:)),
        let identity = identity.flatMap({ sec_identity_create($0.identity) })
      else { return nil }
      let options = tlsOptions(certificate, pin)
      sec_protocol_options_set_local_identity(options.securityProtocolOptions, identity)
      return NWConnection(host: .init(host), port: port, using: NWParameters(tls: options))
    }
    guard url.scheme == "wss" || url.scheme == "ws" else { return nil }
    let parameters: NWParameters =
      url.scheme == "wss" ? NWParameters(tls: tlsOptions(certificate, pin)) : .tcp
    let webSocket = NWProtocolWebSocket.Options()
    webSocket.autoReplyPing = true
    webSocket.maximumMessageSize = Self.maximumSize
    parameters.defaultProtocolStack.applicationProtocols.insert(webSocket, at: 0)
    return NWConnection(to: .url(url), using: parameters)
  }

  private func tlsOptions(_ certificate: Certificate, _ pin: String?) -> NWProtocolTLS.Options {
    let options = NWProtocolTLS.Options()
    sec_protocol_options_set_verify_block(
      options.securityProtocolOptions,
      { _, secTrust, complete in
        let trust = sec_trust_copy_ref(secTrust).takeRetainedValue()
        guard
          let chain = SecTrustCopyCertificateChain(trust) as? [SecCertificate],
          let leaf = chain.first
        else {
          certificate.rejected = true
          complete(false)
          return
        }
        certificate.leaf = leaf
        certificate.fingerprint = leaf.fingerprint
        certificate.rejected = pin != nil && pin != certificate.fingerprint
        complete(!certificate.rejected)
      },
      queue
    )
    return options
  }

  private func receive(_ id: Int, _ connection: NWConnection) {
    connection.receiveMessage { [weak self] data, context, _, error in
      guard let self, self.links[id] != nil else { return }
      let metadata =
        context?.protocolMetadata(definition: NWProtocolWebSocket.definition)
        as? NWProtocolWebSocket.Metadata
      if error != nil || metadata == nil || metadata?.opcode == .close {
        self.finish(id, error)
        return
      }
      if metadata?.opcode == .text, let data, let text = String(data: data, encoding: .utf8) {
        self.sendEvent("message", ["id": id, "text": text])
      }
      self.receive(id, connection)
    }
  }

  private func receiveFrames(_ id: Int, _ link: Link) {
    link.connection.receive(minimumIncompleteLength: 1, maximumLength: 1 << 16) {
      [weak self] data, _, ended, error in
      guard let self, self.links[id] != nil else { return }
      if let data { link.buffer += data }
      while let frame = link.nextFrame() {
        self.sendEvent("message", ["id": id, "text": Self.hex(frame)])
      }
      if error != nil || ended || link.buffer.count > Self.maximumSize {
        self.finish(id, error)
        return
      }
      self.receiveFrames(id, link)
    }
  }

  private func send(_ id: Int, _ text: String) {
    guard let link = links[id] else { return }
    let connection = link.connection
    if link.framed {
      guard let bytes = Self.bytes(text) else { return }
      var frame: [UInt8] = []
      var length = bytes.count
      while length >= 0x80 {
        frame.append(UInt8(length & 0x7f) | 0x80)
        length >>= 7
      }
      frame.append(UInt8(length))
      connection.send(
        content: Data(frame + bytes),
        completion: .contentProcessed { [weak self] error in
          if let error { self?.finish(id, error) }
        }
      )
      return
    }
    let context = NWConnection.ContentContext(
      identifier: "text",
      metadata: [NWProtocolWebSocket.Metadata(opcode: .text)]
    )
    connection.send(
      content: Data(text.utf8),
      contentContext: context,
      isComplete: true,
      completion: .contentProcessed { [weak self] error in
        if let error { self?.finish(id, error) }
      }
    )
  }

  private func proof(_ id: Int, _ code: String) -> String {
    guard
      let server = links[id]?.certificate.leaf,
      let code = Self.bytes(code),
      let proof = identity?.proof(server: server, code: code)
    else { return "" }
    return Self.hex(proof)
  }

  private func finish(_ id: Int, _ error: NWError?) {
    guard let link = links.removeValue(forKey: id) else { return }
    link.connection.cancel()
    let untrusted = link.certificate.rejected
    var refused = false
    if case .tls = error { refused = link.framed && !untrusted }
    sendEvent("close", ["id": id, "untrusted": untrusted, "refused": refused])
  }

  private static func hex(_ bytes: [UInt8]) -> String {
    bytes.map { String(format: "%02x", $0) }.joined()
  }

  private static func bytes(_ hex: String) -> [UInt8]? {
    let digits = hex.compactMap(\.hexDigitValue)
    guard digits.count == hex.count, digits.count % 2 == 0 else { return nil }
    return stride(from: 0, to: digits.count, by: 2).map { UInt8(digits[$0] << 4 | digits[$0 + 1]) }
  }
}
