import SwiftUI
import WebKit
import UIKit

@main
struct NeewhonorApp: App {
    var body: some Scene {
        WindowGroup {
            GameWebView()
                .ignoresSafeArea()
                .persistentSystemOverlays(.hidden)
                .statusBarHidden(true)
                .preferredColorScheme(.dark)
        }
    }
}

@MainActor
struct GameWebView: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> GameController { GameController() }
    func updateUIViewController(_ controller: GameController, context: Context) {}
}

@MainActor
final class GameController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private static let gameURL = URL(string: "https://neewhonor.com/?app=1")!
    private static let cacheMigrationKey = "nh.web-cache-migration.v14.1"
    private var isClearingLegacyCache = false
    private static let gameHosts: Set<String> = ["neewhonor.com", "www.neewhonor.com"]
    private var webView: WKWebView!
    private let errorView = UIStackView()
    private let errorLabel = UILabel()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 9/255, green: 15/255, blue: 25/255, alpha: 1)
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = .audio
        // The game is already installed in this standalone native shell.
        let standalone = """
        if (location.protocol === 'https:' && ['neewhonor.com','www.neewhonor.com'].includes(location.hostname)) {
            try { Object.defineProperty(navigator, 'standalone', { value: true, configurable: true }); } catch (_) {}
        }
        """
        config.userContentController.addUserScript(WKUserScript(source: standalone, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        config.userContentController.add(ShotFeedbackHandler(), name: "nhShotFeedback")
        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = view.backgroundColor
        webView.scrollView.backgroundColor = view.backgroundColor
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.topAnchor), webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor), webView.trailingAnchor.constraint(equalTo: view.trailingAnchor)
        ])
        setupErrorView()
        loadGame()
    }

    private func setupErrorView() {
        errorView.axis = .vertical
        errorView.alignment = .center
        errorView.spacing = 20
        errorView.translatesAutoresizingMaskIntoConstraints = false
        errorLabel.textColor = .white
        errorLabel.numberOfLines = 0
        errorLabel.textAlignment = .center
        errorLabel.font = .preferredFont(forTextStyle: .headline)
        let retry = UIButton(type: .system)
        retry.configuration = .filled()
        retry.setTitle("Tentar novamente", for: .normal)
        retry.addTarget(self, action: #selector(loadGame), for: .touchUpInside)
        errorView.addArrangedSubview(errorLabel)
        errorView.addArrangedSubview(retry)
        view.addSubview(errorView)
        NSLayoutConstraint.activate([
            errorView.centerXAnchor.constraint(equalTo: view.safeAreaLayoutGuide.centerXAnchor),
            errorView.centerYAnchor.constraint(equalTo: view.safeAreaLayoutGuide.centerYAnchor),
            errorView.leadingAnchor.constraint(greaterThanOrEqualTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 24),
            errorView.trailingAnchor.constraint(lessThanOrEqualTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -24)
        ])
        errorView.isHidden = true
    }

    @objc private func loadGame() {
        guard !isClearingLegacyCache else { return }
        errorView.isHidden = true
        webView.isHidden = false

        // Once after this app update, remove only downloaded caches and the old
        // service-worker registrations. Keep cookies, localStorage and IndexedDB.
        if !UserDefaults.standard.bool(forKey: Self.cacheMigrationKey) {
            isClearingLegacyCache = true
            let cacheTypes: Set<String> = [
                WKWebsiteDataTypeDiskCache,
                WKWebsiteDataTypeMemoryCache,
                WKWebsiteDataTypeFetchCache,
                WKWebsiteDataTypeServiceWorkerRegistrations
            ]
            webView.configuration.websiteDataStore.removeData(
                ofTypes: cacheTypes, modifiedSince: .distantPast
            ) { [weak self] in
                Task { @MainActor [weak self] in
                    guard let self else { return }
                    UserDefaults.standard.set(true, forKey: Self.cacheMigrationKey)
                    self.isClearingLegacyCache = false
                    self.loadLatestGame()
                }
            }
            return
        }
        loadLatestGame()
    }

    private func loadLatestGame() {
        // Keep the installed-app marker, but avoid stale HTML from the
        // device or a CDN URL cache on each cold launch or manual retry.
        var components = URLComponents(url: Self.gameURL, resolvingAgainstBaseURL: false)!
        var items = components.queryItems ?? []
        items.append(URLQueryItem(name: "nh_launch", value: UUID().uuidString))
        components.queryItems = items
        var request = URLRequest(
            url: components.url ?? Self.gameURL,
            cachePolicy: .reloadIgnoringLocalCacheData,
            timeoutInterval: 60
        )
        request.setValue("no-cache", forHTTPHeaderField: "Cache-Control")
        webView.load(request)
    }

    private func showError(_ message: String) {
        webView.isHidden = true
        errorLabel.text = message
        errorView.isHidden = false
    }

    private func isGameURL(_ url: URL) -> Bool {
        url.scheme == "https" && Self.gameHosts.contains(url.host?.lowercased() ?? "") && (url.port == nil || url.port == 443)
    }

    private func isGameOrigin(_ origin: WKSecurityOrigin, frame: WKFrameInfo) -> Bool {
        frame.isMainFrame && origin.protocol == "https" && Self.gameHosts.contains(origin.host.lowercased()) && (origin.port == 0 || origin.port == 443)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
        if navigationAction.targetFrame?.isMainFrame == false { decisionHandler(.allow); return }
        if isGameURL(url) {
            if navigationAction.targetFrame == nil {
                decisionHandler(.cancel)
                webView.load(navigationAction.request)
            } else { decisionHandler(.allow) }
            return
        }
        // Do not embed unrelated sites in the game or give them game permissions.
        decisionHandler(.cancel)
        if ["https", "http", "mailto", "tel"].contains(url.scheme?.lowercased() ?? "") {
            UIApplication.shared.open(url)
        }
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(isGameOrigin(origin, frame: frame) ? .prompt : .deny)
    }

    func webView(_ webView: WKWebView, requestDeviceOrientationAndMotionPermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(isGameOrigin(origin, frame: frame) ? .prompt : .deny)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { handleNavigationError(error) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { handleNavigationError(error) }
    private func handleNavigationError(_ error: Error) {
        if (error as NSError).code == NSURLErrorCancelled { return }
        showError("Não foi possível carregar o NEEWHONOR. Verifique a conexão com a internet.")
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        showError("O jogo foi interrompido pelo iOS. Toque para abrir novamente.")
    }
}

@MainActor
private final class ShotFeedbackHandler: NSObject, WKScriptMessageHandler {
    private let impact = UIImpactFeedbackGenerator(style: .light)
    private var lastPulse: TimeInterval = -1

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let origin = message.frameInfo.securityOrigin
        guard message.name == "nhShotFeedback",
              message.frameInfo.isMainFrame,
              origin.protocol == "https",
              ["neewhonor.com", "www.neewhonor.com"].contains(origin.host.lowercased()),
              origin.port == 0 || origin.port == 443,
              (message.body as? String) == "shot",
              UIApplication.shared.applicationState == .active else { return }
        let now = ProcessInfo.processInfo.systemUptime
        guard now - lastPulse >= 0.06 else { return }
        lastPulse = now
        impact.impactOccurred(intensity: 0.65)
        impact.prepare()
    }
}
