Pod::Spec.new do |s|
  s.name           = 'Carpeta'
  s.version        = '1.0.0'
  s.summary        = 'Recuerda la carpeta que la persona eligió'
  s.description    = 'Conserva el permiso de la carpeta de Obsidian entre un inicio y otro.'
  s.author         = 'Habitos'
  s.homepage       = 'https://docs.expo.dev/modules/'
  s.license        = 'Private'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.swift'
end
