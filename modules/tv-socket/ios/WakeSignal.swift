import Foundation
import Network

enum WakeSignal {
  static func send(to host: String, macs: [String], queue: DispatchQueue) {
    for payload in macs.compactMap(payload) {
      let connection = NWConnection(host: .init(host), port: 9, using: .udp)
      for _ in 0..<3 {
        connection.send(content: payload, completion: .idempotent)
      }
      connection.start(queue: queue)
      queue.asyncAfter(deadline: .now() + 3) { connection.cancel() }
    }
  }

  private static func payload(_ mac: String) -> Data? {
    let bytes = mac.split(whereSeparator: { $0 == ":" || $0 == "-" })
      .compactMap { UInt8($0, radix: 16) }
    guard bytes.count == 6 else { return nil }
    return Data([UInt8](repeating: 0xff, count: 6) + (0..<16).flatMap { _ in bytes })
  }
}
