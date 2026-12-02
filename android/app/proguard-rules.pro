# Stage 1 debug APK is not minified. Keep JavascriptInterface names if minify is enabled later.
-keepclassmembers class com.neuavenue.osneu.BrowseBridge {
    @android.webkit.JavascriptInterface <methods>;
}
