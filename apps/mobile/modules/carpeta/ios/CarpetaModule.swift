import ExpoModulesCore
import UIKit
import UniformTypeIdentifiers

/// Elige una carpeta con el selector de iOS y conserva el permiso para el siguiente inicio.
public class CarpetaModule: Module {
  private static let key = "habitos.obsidian.carpeta"
  private var folder: URL?
  private var picking: FolderPicking?

  public func definition() -> ModuleDefinition {
    Name("Carpeta")

    /// Dirección de la carpeta elegida, o null si la persona cancela.
    AsyncFunction("pick") { (promise: Promise) in
      guard self.picking == nil, let screen = self.appContext?.utilities?.currentViewController() else {
        promise.reject("ERR_CARPETA", "No se pudo abrir el selector de carpetas.")
        return
      }
      let picker = UIDocumentPickerViewController(forOpeningContentTypes: [UTType.folder])
      let picking = FolderPicking { url in
        self.picking = nil
        guard let url else {
          promise.resolve(nil)
          return
        }
        guard url.startAccessingSecurityScopedResource() else {
          promise.reject("ERR_CARPETA", "iOS no dio permiso para usar esa carpeta.")
          return
        }
        do {
          let mark = try url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil)
          UserDefaults.standard.set(mark, forKey: Self.key)
        } catch {
          url.stopAccessingSecurityScopedResource()
          promise.reject("ERR_CARPETA", "No se pudo recordar esa carpeta.")
          return
        }
        self.release()
        self.folder = url
        promise.resolve(url.absoluteString)
      }
      self.picking = picking
      picker.delegate = picking
      screen.present(picker, animated: true)
      picker.presentationController?.delegate = picking
    }.runOnQueue(.main)

    /// Vuelve a abrir la última carpeta. null si ya no existe o se perdió el permiso.
    Function("resume") { () -> String? in
      if let folder = self.folder {
        return folder.absoluteString
      }
      guard let mark = UserDefaults.standard.data(forKey: Self.key) else {
        return nil
      }
      var stale = false
      guard let url = try? URL(resolvingBookmarkData: mark, options: [], relativeTo: nil, bookmarkDataIsStale: &stale),
        url.startAccessingSecurityScopedResource() else {
        return nil
      }
      if stale, let fresh = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) {
        UserDefaults.standard.set(fresh, forKey: Self.key)
      }
      self.folder = url
      return url.absoluteString
    }

    Function("forget") {
      self.release()
      UserDefaults.standard.removeObject(forKey: Self.key)
    }

    OnDestroy {
      self.release()
    }
  }

  private func release() {
    folder?.stopAccessingSecurityScopedResource()
    folder = nil
  }
}

private final class FolderPicking: NSObject, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
  private var finish: ((URL?) -> Void)?

  init(_ finish: @escaping (URL?) -> Void) {
    self.finish = finish
  }

  private func end(_ url: URL?) {
    let call = finish
    finish = nil
    call?(url)
  }

  func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
    end(urls.first)
  }

  func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
    end(nil)
  }

  func presentationControllerDidDismiss(_ presentationController: UIPresentationController) {
    end(nil)
  }
}
