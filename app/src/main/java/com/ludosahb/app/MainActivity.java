package com.ludosahb.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.google.android.gms.auth.api.signin.GoogleSignIn;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.auth.api.signin.GoogleSignInClient;
import com.google.android.gms.auth.api.signin.GoogleSignInOptions;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.tasks.Task;

/**
 * لودو صحاب - WebView shell.
 *
 * The whole game is the web app in assets/www. This activity only:
 *  - loads it full screen with JavaScript, storage and audio enabled,
 *  - exposes AndroidApp.signInGoogle() to the page and hands the Google ID token
 *    back through window.__nativeGoogleToken(idToken),
 *  - routes the hardware back button into the page's own window.__back() handler.
 */
public class MainActivity extends Activity {

    private static final String WEB_CLIENT_ID =
            "547957694564-4b3ekqhfh79vbc5534tobec29toslgct.apps.googleusercontent.com";
    private static final int RC_SIGN_IN = 4242;

    private WebView web;
    private GoogleSignInClient gsi;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        web.setWebViewClient(new WebViewClient());
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                request.grant(request.getResources()); // mic for voice chat
            }
        });
        web.addJavascriptInterface(new Bridge(), "AndroidApp");

        setContentView(web, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        GoogleSignInOptions gso = new GoogleSignInOptions.Builder(GoogleSignInOptions.DEFAULT_SIGN_IN)
                .requestIdToken(WEB_CLIENT_ID)
                .requestEmail()
                .build();
        gsi = GoogleSignIn.getClient(this, gso);

        web.loadUrl("file:///android_asset/www/index.html");
    }

    private void js(final String script) {
        if (web != null) web.post(new Runnable() {
            @Override public void run() { web.evaluateJavascript(script, null); }
        });
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != RC_SIGN_IN) return;
        Task<GoogleSignInAccount> task = GoogleSignIn.getSignedInAccountFromIntent(data);
        try {
            GoogleSignInAccount acc = task.getResult(ApiException.class);
            String idToken = acc == null ? null : acc.getIdToken();
            if (idToken == null) {
                js("window.__nativeGoogleError && window.__nativeGoogleError('no_token')");
            } else {
                js("window.__nativeGoogleToken && window.__nativeGoogleToken('" + idToken + "')");
            }
        } catch (ApiException e) {
            js("window.__nativeGoogleError && window.__nativeGoogleError('" + e.getStatusCode() + "')");
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            web.evaluateJavascript(
                    "(function(){try{return (window.__back&&window.__back())||'exit';}catch(e){return 'exit';}})()",
                    value -> {
                        if (value == null || value.contains("exit")) finish();
                    });
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }

    public class Bridge {
        @JavascriptInterface
        public void signInGoogle() {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    gsi.signOut().addOnCompleteListener(t ->
                            startActivityForResult(gsi.getSignInIntent(), RC_SIGN_IN));
                }
            });
        }

        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(new Runnable() { @Override public void run() { finish(); } });
        }
    }
}
