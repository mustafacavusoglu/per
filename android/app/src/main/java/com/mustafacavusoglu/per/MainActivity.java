package com.mustafacavusoglu.per;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Sistem yazı boyutu WebView metnini büyütüp düzeni taşırmasın.
        if (getBridge() != null) getBridge().getWebView().getSettings().setTextZoom(100);
    }
}
