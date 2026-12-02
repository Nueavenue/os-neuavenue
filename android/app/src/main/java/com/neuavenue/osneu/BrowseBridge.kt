package com.neuavenue.osneu

import android.webkit.JavascriptInterface

/**
 * Shell-origin only. Guest WebView must never receive this interface.
 * Methods return JSON strings; injected JS wraps them as Promises (Electron parity).
 */
class BrowseBridge(private val activity: MainActivity) {
    @JavascriptInterface
    fun go(url: String): String = activity.bridgeCall { activity.guestGo(url) }

    @JavascriptInterface
    fun open(url: String): String = go(url)

    @JavascriptInterface
    fun hide(): String = activity.bridgeCall { activity.guestHide() }

    @JavascriptInterface
    fun bounds(rectJson: String): String = activity.bridgeCall { activity.guestBounds(rectJson) }

    @JavascriptInterface
    fun setBounds(rectJson: String): String = bounds(rectJson)

    @JavascriptInterface
    fun back(): String = activity.bridgeCall { activity.guestBack() }

    @JavascriptInterface
    fun forward(): String = activity.bridgeCall { activity.guestForward() }

    @JavascriptInterface
    fun reload(): String = activity.bridgeCall { activity.guestReload() }

    @JavascriptInterface
    fun nav(): String = activity.bridgeCall { activity.guestNav() }
}
