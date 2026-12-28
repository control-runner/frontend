import CryptoKit
import ExpoModulesCore
import Foundation
import Security

struct TvRequestOptions: Record {
  @Field var method = "GET"
  @Field var headers: [String: String] = [:]
  @Field var body: String?
  @Field var pin: String?
  @Field var timeoutMs = 5000.0
}

extension SecCertificate {
  var fingerprint: String {
    SHA256.hash(data: SecCertificateCopyData(self) as Data)
      .map { String(format: "%02x", $0) }.joined()
  }
}

final class TvHttps: NSObject, URLSessionTaskDelegate {
  private let pin: String?
  private var fingerprint = ""
  private var rejected = false
  private var session: URLSession?

  init(pin: String?, queue: DispatchQueue) {
    self.pin = pin
    super.init()
    let configuration = URLSessionConfiguration.ephemeral
    configuration.httpMaximumConnectionsPerHost = 1
    configuration.httpShouldSetCookies = false
    configuration.waitsForConnectivity = false
    let operations = OperationQueue()
    operations.underlyingQueue = queue
    operations.maxConcurrentOperationCount = 1
    session = URLSession(configuration: configuration, delegate: self, delegateQueue: operations)
  }

  func send(
    _ url: URL, _ options: TvRequestOptions, completion: @escaping ([String: Any]) -> Void
  ) {
    var request = URLRequest(url: url, timeoutInterval: options.timeoutMs / 1000)
    request.httpMethod = options.method
    request.httpBody = options.body.map { Data($0.utf8) }
    for (name, value) in options.headers { request.setValue(value, forHTTPHeaderField: name) }
    let task = session?.dataTask(with: request) { [self] data, response, error in
      guard let response = response as? HTTPURLResponse, error == nil else {
        let late = (error as? URLError)?.code == .timedOut
        completion(["failure": rejected ? "untrusted" : late ? "late" : "unreachable"])
        return
      }
      completion([
        "status": response.statusCode,
        "body": String(decoding: data ?? Data(), as: UTF8.self),
        "fingerprint": fingerprint,
      ])
    }
    task?.resume()
  }

  func close() {
    session?.invalidateAndCancel()
    session = nil
  }

  func urlSession(
    _ session: URLSession, didReceive challenge: URLAuthenticationChallenge,
    completionHandler: @escaping (URLSession.AuthChallengeDisposition, URLCredential?) -> Void
  ) {
    guard
      let trust = challenge.protectionSpace.serverTrust,
      let leaf = (SecTrustCopyCertificateChain(trust) as? [SecCertificate])?.first
    else {
      completionHandler(.cancelAuthenticationChallenge, nil)
      return
    }
    fingerprint = leaf.fingerprint
    rejected = pin != nil && pin != fingerprint
    if rejected {
      completionHandler(.cancelAuthenticationChallenge, nil)
    } else {
      completionHandler(.useCredential, URLCredential(trust: trust))
    }
  }

  func urlSession(
    _ session: URLSession, task: URLSessionTask,
    willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest,
    completionHandler: @escaping (URLRequest?) -> Void
  ) {
    completionHandler(nil)
  }
}
