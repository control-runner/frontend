Pod::Spec.new do |s|
  s.name           = 'TvSocket'
  s.version        = '1.0.0'
  s.summary        = 'WebSocket local con certificado fijado para teles'
  s.license        = 'UNLICENSED'
  s.author         = 'Control Runner'
  s.homepage       = 'https://control-runner-api.vercel.app'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files   = '**/*.swift'
end
