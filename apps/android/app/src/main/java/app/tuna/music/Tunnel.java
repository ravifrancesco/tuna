package app.tuna.music;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.LinkProperties;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import androidx.webkit.ProxyConfig;
import androidx.webkit.ProxyController;
import androidx.webkit.WebViewFeature;

import java.io.BufferedReader;
import java.io.File;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.Proxy;
import java.net.ProxySelector;
import java.net.SocketAddress;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executor;
import java.util.concurrent.TimeUnit;

/**
 * Away from home: WireGuard inside the app (tuna-tunnel, from apps/common/tunnel, installed as
 * libtunatunnel.so so Android lets it run), used only by Tuna and only when the server
 * can't be reached directly. The page and the player reach the server through its proxy on
 * 127.0.0.1; everything else, on the device and in the app, goes as usual. The configuration (its
 * private key) stays in the app's own storage: never shown again, never logged. One for the whole
 * app: the music (AudioService) can outlive the window.
 */
final class Tunnel {
    private static final String TAG = "TunaTunnel";
    private static final String KEY = "tunnel";

    private final Context context;
    private final SharedPreferences prefs;
    private final ProxySelector system = ProxySelector.getDefault();
    private Process process;
    /** The running tunnel's input: kept open (closing it ends the tunnel). */
    private Writer input;
    private volatile int port;
    /** The server's host: the only one sent through the tunnel. */
    private volatile String host;
    /** The server it's up for (to start it again as it was). */
    private volatile String server;
    private volatile boolean active;
    private volatile String problem;

    private static Tunnel shared;

    static synchronized Tunnel get(Context context) {
        if (shared == null) shared = new Tunnel(context, Server.prefs(context));
        return shared;
    }

    private Tunnel(Context context, SharedPreferences prefs) {
        this.context = context.getApplicationContext();
        this.prefs = prefs;
        // The app's own connections to the server (the player, covers, checks) through the tunnel while it's on.
        ProxySelector.setDefault(new ProxySelector() {
            @Override
            public List<Proxy> select(URI uri) {
                if (active && host != null && host.equalsIgnoreCase(uri.getHost())) {
                    return Collections.singletonList(new Proxy(Proxy.Type.HTTP, new InetSocketAddress("127.0.0.1", port)));
                }
                return system != null ? system.select(uri) : Collections.singletonList(Proxy.NO_PROXY);
            }

            @Override
            public void connectFailed(URI uri, SocketAddress address, IOException e) {
                // the next request tries again
            }
        });
    }

    boolean configured() {
        return prefs.getString(KEY, null) != null;
    }

    boolean active() {
        return active;
    }

    /** Why the tunnel last couldn't start, if it couldn't. */
    String problem() {
        return problem;
    }

    private String binary() {
        return new File(context.getApplicationInfo().nativeLibraryDir, "libtunatunnel.so").getPath();
    }

    /** The network's DNS servers (a Linux build of the tunnel can't find them on Android itself). */
    private String dns() {
        List<String> servers = new ArrayList<>();
        ConnectivityManager networks = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
        LinkProperties link = networks == null ? null : networks.getLinkProperties(networks.getActiveNetwork());
        if (link != null) for (InetAddress a : link.getDnsServers()) servers.add(a.getHostAddress());
        servers.add("1.1.1.1");
        return String.join(",", servers);
    }

    /** Runs the tunnel with this configuration; its first line ("PORT n", "OK", "ERROR …"), or null if none came in time. */
    private String launch(String config, boolean check, int reuse) throws IOException {
        List<String> command = new ArrayList<>(List.of(binary(), "-dns", dns()));
        if (check) command.add("-check");
        // Started again: on the port it had, so the page and the player carry on through it.
        if (!check && reuse > 0) command.addAll(List.of("-port", String.valueOf(reuse)));
        Process p = new ProcessBuilder(command).redirectErrorStream(true).start();
        Writer in = new OutputStreamWriter(p.getOutputStream(), StandardCharsets.UTF_8);
        in.write(config);
        in.write("\n.\n");
        in.flush(); // (left open: closing it ends the tunnel)
        String[] first = new String[1];
        CountDownLatch said = new CountDownLatch(1);
        new Thread(() -> {
            try {
                first[0] = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8)).readLine();
            } catch (IOException ignored) {
                // gone
            }
            said.countDown();
        }, "tuna-tunnel-out").start();
        try {
            said.await(15, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
        if (check) {
            p.destroy();
        } else {
            process = p;
            input = in;
        }
        return first[0];
    }

    /** A configuration, checked by the tunnel itself and kept: null, or what's wrong with it. */
    String save(String config) {
        try {
            String said = launch(config, true, 0);
            if (said == null) return "the tunnel didn't answer";
            if (!said.equals("OK")) return said.replaceFirst("^ERROR ", "");
        } catch (IOException e) {
            return e.getMessage();
        }
        stop();
        prefs.edit().putString(KEY, config.trim()).apply();
        return null;
    }

    void remove() {
        stop();
        prefs.edit().remove(KEY).apply();
    }

    /** Up (or already up) for this server: true once its proxy listens. Off the main thread. */
    synchronized boolean start(String server) {
        if (active && process != null && alive(process)) return true;
        // The port it had last time, when it's free: the page's proxy and the player's addresses stay as they were.
        int was = port;
        stop();
        String config = prefs.getString(KEY, null);
        if (config == null) return false;
        host = Uri.parse(server).getHost();
        this.server = server;
        try {
            long began = System.currentTimeMillis();
            String said = launch(config, false, was);
            if (said != null && said.startsWith("PORT ")) {
                port = Integer.parseInt(said.substring(5).trim());
                active = true;
                problem = null;
                note((was > 0 ? "tunnel: started again" + (port == was ? " on the same port " : " on another port ") : "tunnel: started on port ") + port + " (" + (System.currentTimeMillis() - began) + " ms)");
                return true;
            }
            problem = said == null ? "the tunnel didn't answer" : said.replaceFirst("^ERROR ", "");
        } catch (IOException | NumberFormatException e) {
            problem = e.getMessage();
        }
        Log.w(TAG, "couldn't start: " + problem);
        stop();
        return false;
    }

    /** What happened to the tunnel lately, for Tuna's log: the page takes them (tunnel.log). */
    private final List<JSONObject> notes = new ArrayList<>();

    synchronized void note(String text) {
        try {
            notes.add(new JSONObject().put("at", System.currentTimeMillis()).put("text", text));
        } catch (JSONException ignored) {
            // can't happen
        }
        while (notes.size() > 100) notes.remove(0);
    }

    synchronized JSONArray takeNotes() {
        JSONArray all = new JSONArray(notes);
        notes.clear();
        return all;
    }

    /** The server's address only works at home (a private one, or a home network's name) and the phone isn't on Wi-Fi. */
    boolean onlyAway(String server) {
        if (!configured()) return false;
        String host = Uri.parse(server).getHost();
        if (host == null) return false;
        host = host.toLowerCase(java.util.Locale.ROOT);
        ConnectivityManager networks = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
        android.net.NetworkCapabilities caps = networks == null ? null : networks.getNetworkCapabilities(networks.getActiveNetwork());
        if (caps == null || caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI) || caps.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET)) return false;
        boolean privateIp = host.matches("^(10\\.\\d+|192\\.168|172\\.(1[6-9]|2\\d|3[01]))\\.\\d+\\.\\d+$") || host.matches("^192\\.168\\.\\d+\\.\\d+$");
        boolean homeName = !host.contains(".") || host.endsWith(".local") || host.endsWith(".lan") || host.endsWith(".home") || host.endsWith(".internal") || host.endsWith(".home.arpa");
        return privateIp || homeName;
    }

    /** Up, and its program still running (Android ends apps' helper programs in the background). */
    synchronized boolean running() {
        return active && process != null && alive(process);
    }

    /** Ended while Tuna was in the background: started again as it was (same port). Off the main thread. */
    boolean revive() {
        String s = server;
        return s != null && start(s);
    }

    synchronized void stop() {
        active = false;
        if (process != null) process.destroy();
        process = null;
        input = null;
    }

    private static boolean alive(Process p) {
        try {
            p.exitValue();
            return false;
        } catch (IllegalThreadStateException e) {
            return true;
        }
    }

    /** The page's connections to the server through the tunnel, or not, as it is now; then `done` (main thread). */
    void applyToPage(Runnable done) {
        Handler main = new Handler(Looper.getMainLooper());
        Executor onMain = main::post;
        // (A web view too old to be told: the page goes as it is, the player through the tunnel all the same.)
        if (WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE) && active) {
            ProxyConfig.Builder config = new ProxyConfig.Builder().addProxyRule("127.0.0.1:" + port);
            // Only the server through it, where the web view can do that; else all (the tunnel sends the rest straight on).
            if (WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE_REVERSE_BYPASS)) {
                config.addBypassRule(host).setReverseBypassEnabled(true);
            }
            ProxyController.getInstance().setProxyOverride(config.build(), onMain, done);
        } else if (WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)) {
            ProxyController.getInstance().clearProxyOverride(onMain, done);
        } else {
            main.post(done);
        }
    }
}
