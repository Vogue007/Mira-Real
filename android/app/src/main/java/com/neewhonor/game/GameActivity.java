package com.neewhonor.game;

import android.Manifest;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

public final class GameActivity extends ComponentActivity {
    private static final String PREVIEW = "https://vogue007.github.io/Neewhonor-Teste/";
    private static final String OFFICIAL = "https://neewhonor.com/";
    private static final int MEDIA_REQUEST = 702;
    private static final int GOLD = 0xffFFCA5C, DARK = 0xff090F19;
    private WebView web;
    private FrameLayout root;
    private LinearLayout loading;
    private TextView status;
    private ProgressBar progress;
    private Button retry;
    private PermissionRequest pending;
    private boolean foreground, failed;
    private long lastPulse = -1000;

    private String baseUrl() { return BuildConfig.OFFLINE_PREVIEW ? PREVIEW : OFFICIAL; }
    private boolean trustedOrigin(Uri uri) {
        if (uri == null || !"https".equalsIgnoreCase(uri.getScheme()) ||
                (uri.getPort() != -1 && uri.getPort() != 443)) return false;
        String host = uri.getHost();
        return BuildConfig.OFFLINE_PREVIEW ? "vogue007.github.io".equalsIgnoreCase(host) :
                ("neewhonor.com".equalsIgnoreCase(host) || "www.neewhonor.com".equalsIgnoreCase(host));
    }
    private boolean trustedPage(Uri uri) {
        if (!trustedOrigin(uri)) return false;
        if (!BuildConfig.OFFLINE_PREVIEW) return true;
        String path = uri.getPath();
        return path != null && (path.equals("/Neewhonor-Teste") || path.startsWith("/Neewhonor-Teste/"));
    }
    private boolean gameIsCurrent() {
        return web != null && web.getUrl() != null && trustedPage(Uri.parse(web.getUrl()));
    }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { confirmExit(); }
        });
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        immersive();
        root = new FrameLayout(this);
        root.setBackgroundColor(DARK);
        web = new WebView(this);
        web.setBackgroundColor(DARK);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        buildLoading();
        setContentView(root);
        configureWeb();
        if (state == null || web.restoreState(state) == null) loadLatest();
        else loading.setVisibility(View.GONE);
    }
    private void immersive() {
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
    }
    private void buildLoading() {
        loading = new LinearLayout(this);
        loading.setOrientation(LinearLayout.VERTICAL);
        loading.setGravity(Gravity.CENTER);
        loading.setPadding(32, 24, 32, 24);
        loading.setBackgroundColor(DARK);
        TextView title = new TextView(this);
        title.setText(BuildConfig.OFFLINE_PREVIEW ? "NEEWHONOR • TESTE" : "NEEWHONOR");
        title.setTextColor(GOLD);
        title.setTextSize(27);
        title.setGravity(Gravity.CENTER);
        loading.addView(title);
        status = new TextView(this);
        status.setTextColor(Color.WHITE);
        status.setGravity(Gravity.CENTER);
        status.setPadding(0, 20, 0, 16);
        loading.addView(status);
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        loading.addView(progress, new LinearLayout.LayoutParams(300, 12));
        retry = new Button(this);
        retry.setText("Tentar novamente");
        retry.setOnClickListener(v -> loadLatest());
        retry.setVisibility(View.GONE);
        loading.addView(retry);
        root.addView(loading, new FrameLayout.LayoutParams(-1, -1));
    }
    private void configureWeb() {
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri uri = req.getUrl();
                if (!req.isForMainFrame()) return false;
                if (trustedPage(uri)) return false;
                // Preview must never open the live wallet/online game from inside its native shell.
                if (BuildConfig.OFFLINE_PREVIEW) return true;
                if ("https".equalsIgnoreCase(uri.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (Exception ignored) {}
                }
                return true;
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (!failed && trustedPage(Uri.parse(url))) {
                    loading.setVisibility(View.GONE);
                    // Older WebViews may not support document-start injection.
                    view.evaluateJavascript("try{Object.defineProperty(navigator,'standalone',{value:true,configurable:true})}catch(e){}", null);
                }
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError error) {
                if (req.isForMainFrame()) showError("Não foi possível carregar o jogo. Verifique a internet.");
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse error) {
                if (req.isForMainFrame() && error.getStatusCode() >= 400) showError("Servidor indisponível. Tente novamente.");
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int value) {
                if (!failed) progress.setProgress(value);
            }
            @Override public void onPermissionRequest(PermissionRequest request) {
                handleMedia(request);
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest request) {
                if (pending == request) pending = null;
            }
        });
        // AndroidX's origin-restricted message channel; never addJavascriptInterface.
        Set<String> origins = new HashSet<>();
        if (BuildConfig.OFFLINE_PREVIEW) origins.add("https://vogue007.github.io");
        else origins.addAll(Arrays.asList("https://neewhonor.com", "https://www.neewhonor.com"));
        boolean bridge = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER);
        if (bridge) {
            WebViewCompat.addWebMessageListener(web, "nhAndroidFeedback", origins,
                (view, message, origin, mainFrame, reply) -> {
                    if (mainFrame && foreground && trustedOrigin(origin) &&
                            gameIsCurrent() && message.getType() == androidx.webkit.WebMessageCompat.TYPE_STRING && "shot".equals(message.getData())) vibrateShot();
                });
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            String script = "if(window===window.top){try{Object.defineProperty(navigator,'standalone',{value:true,configurable:true})}catch(e){}";
            if (bridge) script += "try{window.webkit=window.webkit||{};window.webkit.messageHandlers=window.webkit.messageHandlers||{};window.webkit.messageHandlers.nhShotFeedback={postMessage:function(m){if(m==='shot')nhAndroidFeedback.postMessage(m)}}}catch(e){}";
            WebViewCompat.addDocumentStartJavaScript(web, script + "}", origins);
        }
    }
    private void loadLatest() {
        failed = false;
        loading.setVisibility(View.VISIBLE);
        progress.setVisibility(View.VISIBLE);
        progress.setProgress(0);
        retry.setVisibility(View.GONE);
        status.setText("Carregando o jogo…");
        // Preserve cookies and localStorage; a unique HTTPS navigation avoids stale page URLs.
        String url = Uri.parse(baseUrl()).buildUpon().appendQueryParameter("app","1")
                .appendQueryParameter("nh_launch", UUID.randomUUID().toString()).build().toString();
        web.loadUrl(url, java.util.Collections.singletonMap("Cache-Control", "no-cache"));
    }
    private void showError(String message) {
        failed = true;
        loading.setVisibility(View.VISIBLE);
        status.setText(message);
        progress.setVisibility(View.GONE);
        retry.setVisibility(View.VISIBLE);
    }
    private void handleMedia(PermissionRequest request) {
        if (!foreground || !trustedOrigin(request.getOrigin()) || !gameIsCurrent() || pending != null) {
            request.deny(); return;
        }
        ArrayList<String> missing = new ArrayList<>();
        for (String resource : request.getResources()) {
            String permission = permissionFor(resource);
            if (permission == null) { request.deny(); return; }
            if (checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED && !missing.contains(permission)) missing.add(permission);
        }
        pending = request;
        if (missing.isEmpty()) grantPending();
        else requestPermissions(missing.toArray(new String[0]), MEDIA_REQUEST);
    }
    private String permissionFor(String resource) {
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return Manifest.permission.CAMERA;
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return Manifest.permission.RECORD_AUDIO;
        return null;
    }
    private void grantPending() {
        PermissionRequest request = pending;
        pending = null;
        if (request == null) return;
        if (!trustedOrigin(request.getOrigin()) || !gameIsCurrent() || isFinishing()) { request.deny(); return; }
        for (String resource : request.getResources()) {
            String permission = permissionFor(resource);
            if (permission == null || checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) { request.deny(); return; }
        }
        request.grant(request.getResources());
    }
    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == MEDIA_REQUEST) grantPending();
    }
    private void vibrateShot() {
        long now = SystemClock.elapsedRealtime();
        if (now - lastPulse < 60) return;
        lastPulse = now;
        Vibrator v = Build.VERSION.SDK_INT >= 31 ?
            getSystemService(VibratorManager.class).getDefaultVibrator() : getSystemService(Vibrator.class);
        if (v != null && v.hasVibrator()) v.vibrate(VibrationEffect.createOneShot(25, v.hasAmplitudeControl() ? 70 : VibrationEffect.DEFAULT_AMPLITUDE));
    }
    @Override protected void onResume() {
        super.onResume(); foreground = true;
        if (web != null) web.onResume();
        immersive();
    }
    @Override protected void onPause() {
        foreground = false;
        if (web != null) web.onPause();
        super.onPause();
    }
    @Override protected void onSaveInstanceState(Bundle out) {
        if (web != null) web.saveState(out);
        super.onSaveInstanceState(out);
    }
    private void confirmExit() {
        new AlertDialog.Builder(this).setTitle("Sair do NEEWHONOR?")
            .setMessage("Se estiver em uma partida, confirme apenas quando terminar.")
            .setNegativeButton("Continuar", null).setPositiveButton("Sair", (d,w) -> finish()).show();
    }
    @Override protected void onDestroy() {
        if (pending != null) { pending.deny(); pending = null; }
        if (web != null) { web.stopLoading(); root.removeView(web); web.destroy(); web = null; }
        super.onDestroy();
    }
}
