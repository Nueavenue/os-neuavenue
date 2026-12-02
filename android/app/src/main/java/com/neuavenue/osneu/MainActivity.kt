package com.neuavenue.osneu

import android.annotation.SuppressLint
import android.graphics.Color
import android.os.Bundle
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

/**
 * Stage 1 PoC: Shell WebView (os.neuavenue.com) + Guest WebView overlay
 * (daf.neu target). window.neuos.browse matches Electron go/hide/bounds.
 */
class MainActivity : AppCompatActivity() {
    private lateinit var shell: WebView
    private lateinit var guest: WebView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        shell = findViewById(R.id.shellWebView)
        guest = findViewById(R.id.guestWebView)
        configureWebView(shell, javascriptInterface = true)
        configureWebView(guest, javascriptInterface = false)
        attachShellClient()
        attachGuestClient()
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    when {
                        guest.visibility == View.VISIBLE && guest.canGoBack() -> guest.goBack()
                        shell.canGoBack() -> shell.goBack()
                        else -> moveTaskToBack(true)
                    }
                }
            },
        )
        if (WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_JAVASCRIPT)) {
            WebViewCompat.addDocumentStartJavaScript(
                shell,
                BRIDGE_JS,
                setOf(SHELL_ORIGIN),
            )
        }
        shell.loadUrl(SHELL_URL)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView(view: WebView, javascriptInterface: Boolean) {
        view.setBackgroundColor(Color.parseColor("#111111"))
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            javaScriptCanOpenWindowsAutomatically = true
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            cacheMode = WebSettings.LOAD_DEFAULT
            mediaPlaybackRequiresUserGesture = true
            allowFileAccess = false
            allowContentAccess = false
            setSupportMultipleWindows(true)
            setSupportZoom(true)
            builtInZoomControls = false
            displayZoomControls = false
            useWideViewPort = true
            loadWithOverviewMode = true
        }
        CookieManager.getInstance().setAcceptCookie(true)
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, true)
        if (javascriptInterface) {
            view.addJavascriptInterface(BrowseBridge(this), "NeuOsBrowse")
        }
    }

    private fun attachShellClient() {
        shell.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView, url: String, favicon: android.graphics.Bitmap?) {
                injectBridge()
            }

            override fun onPageFinished(view: WebView, url: String) {
                injectBridge()
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                return false
            }
        }
        shell.webChromeClient = WebChromeClient()
    }

    private fun attachGuestClient() {
        guest.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                return false
            }

            override fun onPageFinished(view: WebView, url: String) {
                dispatchNavigated(url, view.title)
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
                dispatchNavigated(url, view.title)
            }
        }
        guest.webChromeClient = object : WebChromeClient() {
            override fun onCreateWindow(
                view: WebView,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: android.os.Message,
            ): Boolean {
                val transport = resultMsg.obj as WebView.WebViewTransport
                val popup = WebView(view.context)
                popup.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(
                        v: WebView,
                        request: WebResourceRequest,
                    ): Boolean {
                        val href = request.url.toString()
                        guest.loadUrl(href)
                        dispatchOpenTab(href)
                        return true
                    }
                }
                transport.webView = popup
                resultMsg.sendToTarget()
                return true
            }
        }
    }

    private fun injectBridge() {
        shell.evaluateJavascript(BRIDGE_JS, null)
    }

    private fun dispatchNavigated(url: String, title: String?) {
        if (url.isBlank() || url == "about:blank") return
        val payload = JSONObject()
            .put("href", url)
            .put("title", title ?: "")
            .toString()
        shell.post {
            shell.evaluateJavascript(
                "window.__neuosDispatchNavigated && window.__neuosDispatchNavigated($payload)",
                null,
            )
        }
    }

    private fun dispatchOpenTab(href: String) {
        val payload = JSONObject().put("href", href).toString()
        shell.post {
            shell.evaluateJavascript(
                "window.__neuosDispatchOpenTab && window.__neuosDispatchOpenTab($payload)",
                null,
            )
        }
    }

    fun <T> bridgeCall(block: () -> T): T {
        if (Looper.myLooper() == Looper.getMainLooper()) return block()
        val latch = CountDownLatch(1)
        var result: T? = null
        var error: Throwable? = null
        runOnUiThread {
            try {
                result = block()
            } catch (t: Throwable) {
                error = t
            } finally {
                latch.countDown()
            }
        }
        latch.await(4, TimeUnit.SECONDS)
        error?.let { throw it }
        @Suppress("UNCHECKED_CAST")
        return result as T
    }

    fun guestGo(url: String): String {
        val trimmed = url.trim()
        if (trimmed.isEmpty()) {
            return JSONObject().put("ok", false).put("reason", "empty").toString()
        }
        val scheme = android.net.Uri.parse(trimmed).scheme?.lowercase()
        if (scheme != "http" && scheme != "https") {
            return JSONObject().put("ok", false).put("reason", "scheme").toString()
        }
        guest.loadUrl(trimmed)
        if (guest.layoutParams.width > 0 && guest.layoutParams.height > 0) {
            guest.visibility = View.VISIBLE
        }
        return JSONObject().put("ok", true).put("href", trimmed).toString()
    }

    fun guestHide(): String {
        guest.visibility = View.GONE
        guest.stopLoading()
        return JSONObject().put("ok", true).toString()
    }

    fun guestBounds(rectJson: String): String {
        val o = JSONObject(rectJson)
        val density = resources.displayMetrics.density
        val x = (o.optDouble("x", 0.0) * density).roundToInt()
        val y = (o.optDouble("y", 0.0) * density).roundToInt()
        val w = (o.optDouble("width", 0.0) * density).roundToInt().coerceAtLeast(0)
        val h = (o.optDouble("height", 0.0) * density).roundToInt().coerceAtLeast(0)
        val lp = FrameLayout.LayoutParams(w, h).apply {
            leftMargin = x.coerceAtLeast(0)
            topMargin = y.coerceAtLeast(0)
            gravity = Gravity.TOP or Gravity.START
        }
        guest.layoutParams = lp
        if (w > 8 && h > 8) guest.visibility = View.VISIBLE else guest.visibility = View.GONE
        return JSONObject().put("ok", true).toString()
    }

    fun guestBack(): String {
        if (guest.canGoBack()) {
            guest.goBack()
            return JSONObject().put("ok", true).put("href", guest.url ?: "").toString()
        }
        return JSONObject().put("ok", false).put("reason", "no-back").toString()
    }

    fun guestForward(): String {
        if (guest.canGoForward()) {
            guest.goForward()
            return JSONObject().put("ok", true).put("href", guest.url ?: "").toString()
        }
        return JSONObject().put("ok", false).put("reason", "no-forward").toString()
    }

    fun guestReload(): String {
        guest.reload()
        return JSONObject().put("ok", true).put("href", guest.url ?: "").toString()
    }

    fun guestNav(): String {
        return JSONObject()
            .put("ok", true)
            .put("href", guest.url ?: "")
            .put("canGoBack", guest.canGoBack())
            .put("canGoForward", guest.canGoForward())
            .put("zoom", 1)
            .toString()
    }

    override fun onDestroy() {
        guest.stopLoading()
        shell.stopLoading()
        super.onDestroy()
    }

    companion object {
        const val SHELL_ORIGIN = "https://os.neuavenue.com"
        const val SHELL_URL = "https://os.neuavenue.com/"

        /**
         * Injected into the Shell WebView only. Wraps NeuOsBrowse JSON strings
         * as Promises so LandingBrowser.tsx can await browse.go / browse.bounds.
         * GRANT aliases: open = go, setBounds = bounds. Does not set neuos.quit.
         */
        const val BRIDGE_JS = """
(function () {
  if (window.__neuosBrowseInjected && window.neuos && window.neuos.browse) return;
  window.__neuosBrowseInjected = true;
  var native = window.NeuOsBrowse;
  function parse(s) {
    try { return JSON.parse(s); } catch (e) { return { ok: false, reason: String(e) }; }
  }
  function call(name, arg) {
    try {
      if (!native || typeof native[name] !== 'function') {
        return Promise.resolve({ ok: false, reason: 'no-bridge' });
      }
      var raw = (arg === undefined) ? native[name]() : native[name](typeof arg === 'string' ? arg : JSON.stringify(arg));
      return Promise.resolve(parse(raw));
    } catch (e) {
      return Promise.resolve({ ok: false, reason: String(e) });
    }
  }
  var navCbs = [];
  var tabCbs = [];
  window.neuos = window.neuos || {};
  window.neuos.browse = {
    go: function (url) { return call('go', String(url || '')); },
    open: function (url) { return call('go', String(url || '')); },
    hide: function () { return call('hide'); },
    bounds: function (rect) { return call('bounds', rect); },
    setBounds: function (rect) { return call('bounds', rect); },
    back: function () { return call('back'); },
    forward: function () { return call('forward'); },
    reload: function () { return call('reload'); },
    mute: function () { return Promise.resolve({ ok: true, muted: false }); },
    zoom: function () { return Promise.resolve({ ok: true, zoom: 1 }); },
    nav: function () { return call('nav'); },
    newWindow: function (url) { return call('go', String(url || '')); },
    snapshot: function () { return Promise.resolve({ ok: false, reason: 'poc' }); },
    framePolicy: function () { return Promise.resolve({ ok: true, blocked: false }); },
    openExternal: function (url) { return call('go', String(url || '')); },
    onDownload: function () { return function () {}; },
    onNavigated: function (cb) {
      navCbs.push(cb);
      return function () { navCbs = navCbs.filter(function (x) { return x !== cb; }); };
    },
    onOpenTab: function (cb) {
      tabCbs.push(cb);
      return function () { tabCbs = tabCbs.filter(function (x) { return x !== cb; }); };
    },
    onInspect: function () { return function () {}; },
    openDownload: function () { return Promise.resolve({ ok: false, reason: 'poc' }); },
    showDownload: function () { return Promise.resolve({ ok: false, reason: 'poc' }); },
    devtools: function () { return Promise.resolve({ ok: true }); },
    sitePolicy: {
      get: function () { return Promise.resolve({ ok: true, policy: 'default' }); },
      set: function () { return Promise.resolve({ ok: true, policy: 'default' }); }
    },
    onPopupBlocked: function () { return function () {}; },
    onCopyToAppNeu: function () { return function () {}; }
  };
  window.__neuosDispatchNavigated = function (payload) {
    navCbs.forEach(function (cb) { try { cb(payload); } catch (e) {} });
  };
  window.__neuosDispatchOpenTab = function (payload) {
    tabCbs.forEach(function (cb) { try { cb(payload); } catch (e) {} });
  };
})();
"""
    }
}
