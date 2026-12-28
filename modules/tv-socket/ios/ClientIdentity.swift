import CryptoKit
import Foundation
import Security

struct ClientIdentity {
  let identity: SecIdentity
  let certificate: SecCertificate

  private static let tag = Data("controlrunner.googletv".utf8)

  static func load() -> ClientIdentity? {
    guard
      let key = storedKey(),
      let publicKey = SecKeyCopyPublicKey(key),
      let encoded = SecKeyCopyExternalRepresentation(publicKey, nil) as Data?,
      let der = certificate(publicKey: [UInt8](encoded), signedBy: key),
      let certificate = SecCertificateCreateWithData(nil, der as CFData),
      let identity = SecIdentityCreate(nil, certificate, key)
    else { return nil }
    return ClientIdentity(identity: identity, certificate: certificate)
  }

  func proof(server: SecCertificate, code: [UInt8]) -> [UInt8]? {
    guard
      code.count == 3,
      let client = Self.rsaNumbers(certificate),
      let server = Self.rsaNumbers(server)
    else { return nil }
    return Array(SHA256.hash(data: client + server + code.dropFirst()))
  }

  private static func storedKey() -> SecKey? {
    let query: [CFString: Any] = [
      kSecClass: kSecClassKey,
      kSecAttrKeyType: kSecAttrKeyTypeRSA,
      kSecAttrApplicationTag: tag,
      kSecReturnRef: true,
    ]
    var item: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &item)
    if status == errSecSuccess, let item { return (item as! SecKey) }
    guard status == errSecItemNotFound else { return nil }
    let attributes: [CFString: Any] = [
      kSecAttrKeyType: kSecAttrKeyTypeRSA,
      kSecAttrKeySizeInBits: 2048,
      kSecPrivateKeyAttrs: [
        kSecAttrIsPermanent: true,
        kSecAttrApplicationTag: tag,
        kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
      ] as [CFString: Any],
    ]
    return SecKeyCreateRandomKey(attributes as CFDictionary, nil)
  }

  private static func certificate(publicKey: [UInt8], signedBy key: SecKey) -> Data? {
    let null: [UInt8] = [0x05, 0x00]
    let rsaEncryption: [UInt8] = [
      0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01,
    ]
    let sha256WithRSA: [UInt8] = [
      0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b,
    ]
    let commonName: [UInt8] = [0x06, 0x03, 0x55, 0x04, 0x03]
    let basicConstraints: [UInt8] = [0x06, 0x03, 0x55, 0x1d, 0x13]
    let alternativeName: [UInt8] = [0x06, 0x03, 0x55, 0x1d, 0x11]

    let algorithm = der(0x30, sha256WithRSA + null)
    let name = der(
      0x30, der(0x31, der(0x30, commonName + der(0x0c, Array("Control Runner".utf8)))))
    let validity = der(
      0x30,
      der(0x17, Array("200101000000Z".utf8)) + der(0x17, Array("491231235959Z".utf8)))
    let keyInfo = der(
      0x30, der(0x30, rsaEncryption + null) + der(0x03, [0x00] + publicKey))
    let authority = der(0x30, [0x01, 0x01, 0xff, 0x02, 0x01, 0x00])
    let hosts = der(0x30, der(0x82, Array("controlrunner".utf8)))
    let extensions = der(
      0xa3,
      der(
        0x30,
        der(0x30, basicConstraints + der(0x04, authority))
          + der(0x30, alternativeName + der(0x04, hosts))))
    let version = der(0xa0, der(0x02, [0x02]))
    let serial = der(0x02, [0x03, 0xe8])

    let body = der(
      0x30,
      version + serial + algorithm + name + validity + name + keyInfo + extensions)
    guard
      let signature = SecKeyCreateSignature(
        key, .rsaSignatureMessagePKCS1v15SHA256, Data(body) as CFData, nil) as Data?
    else { return nil }
    return Data(der(0x30, body + algorithm + der(0x03, [0x00] + [UInt8](signature))))
  }

  private static func der(_ tag: UInt8, _ content: [UInt8]) -> [UInt8] {
    let count = content.count
    if count < 0x80 { return [tag, UInt8(count)] + content }
    if count < 0x100 { return [tag, 0x81, UInt8(count)] + content }
    return [tag, 0x82, UInt8(count >> 8), UInt8(count & 0xff)] + content
  }

  private static func rsaNumbers(_ certificate: SecCertificate) -> [UInt8]? {
    guard
      let key = SecCertificateCopyKey(certificate),
      let attributes = SecKeyCopyAttributes(key) as? [CFString: Any],
      attributes[kSecAttrKeyType] as? String == kSecAttrKeyTypeRSA as String,
      let encoded = SecKeyCopyExternalRepresentation(key, nil) as Data?
    else { return nil }
    let bytes = [UInt8](encoded)
    guard
      let list = value(bytes, 0),
      let modulus = value(bytes, list.lowerBound),
      let exponent = value(bytes, modulus.upperBound)
    else { return nil }
    return Array(bytes[modulus].drop { $0 == 0 }) + Array(bytes[exponent].drop { $0 == 0 })
  }

  private static func value(_ bytes: [UInt8], _ start: Int) -> Range<Int>? {
    guard start + 1 < bytes.count else { return nil }
    var length = Int(bytes[start + 1])
    var from = start + 2
    if length >= 0x80 {
      let size = length - 0x80
      guard size <= 2, from + size <= bytes.count else { return nil }
      length = bytes[from..<from + size].reduce(0) { $0 << 8 | Int($1) }
      from += size
    }
    guard from + length <= bytes.count else { return nil }
    return from..<from + length
  }
}
