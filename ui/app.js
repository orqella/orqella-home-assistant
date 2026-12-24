(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let context = { node: { id: "local", name: "local" }, config: {} };
  let opened = false;
  let busy = false;
  let lastStatus = null;

  const backend = (path, method = "GET", body) =>
    window.orqella.call("backend.request", {
      method,
      path,
      ...(body !== undefined ? { body } : {}),
    });

  const showError = (title, detail, setup, canConfigure = false) => {
    $("title").textContent = title;
    $("title").className = "error";
    $("detail").textContent = detail;
    $("actions").hidden = false;
    $("configure").hidden = !canConfigure;
    $("setup").textContent = setup || "";
    $("setup").hidden = !setup;
  };

  const openDashboard = async () => {
    if (busy) return;
    busy = true;
    opened = false;
    $("actions").hidden = true;
    $("setup").hidden = true;
    $("title").className = "";
    $("title").textContent = "Opening dashboard…";
    $("detail").textContent = `Connecting to ${context.node?.name || "this machine"}.`;
    const mount = "homeassistant";
    const node = context.node?.id || "local";
    try {
      // An existing mount is sufficient. Voice, API tokens and the optional
      // integration helper are independent of dashboard sign-in.
      const machine = context.node?.name || "this machine";
      const grants = context.module?.granted_permissions;
      if (grants && !grants.includes("node.proxy:homeassistant")) {
        showError("Dashboard access is off", `Review the Home Assistant proxy permission on ${machine} in Settings → Apps.`);
        return;
      }
      let proxy;
      try {
        proxy = await window.orqella.call("proxy.status", { mount, node });
      } catch (error) {
        lastStatus = grants && !grants.includes("backend") ? null : await backend("/api/status").catch(() => null);
        showError(
          "Check the Home Assistant dashboard proxy",
          `Could not verify the mount on ${machine}. Check Settings → Apps → Home Assistant. ${error.message || ""}`,
          lastStatus?.proxy_example || "",
          !grants || grants.includes("node.proxy.manage:homeassistant"),
        );
        return;
      }
      if (!proxy?.ok) {
        showError(
          "Home Assistant is not reachable",
          `Proxy on ${machine}: ${proxy?.error || "No response from Home Assistant."} Check the address and service there.`,
          "",
          !grants || grants.includes("node.proxy.manage:homeassistant"),
        );
        return;
      }
      if (grants && !grants.includes("app.open")) {
        showError("Dashboard is reachable", `Review Open app access on ${machine} in Settings → Apps.`);
        return;
      }
      $("detail").textContent = `Reachable from ${machine}. Sign in inside Home Assistant if asked.`;
      const configured = String(context.config?.dashboard_path || "/lovelace/0").trim();
      const path = configured.startsWith("/") ? configured : `/${configured}`;
      const result = await window.orqella.call("app.open", {
        mount,
        node,
        path,
      });
      if (result?.ok === false) {
        throw new Error(result.error || "The app surface did not open.");
      }
      opened = true;
      $("title").textContent = "Home Assistant is open";
      $("detail").textContent = `Opened from ${machine}. Check your sign-in inside Home Assistant. Voice setup is optional.`;
    } catch (error) {
      showError(
        "Could not open Home Assistant",
        error.message || "The Home Assistant service is unavailable.",
      );
    } finally {
      busy = false;
    }
  };

  async function configureProxy() {
    if (busy) return;
    const base = lastStatus?.ha?.url || context.config?.ha_url || "";
    if (!base) {
      showError(
        "Home Assistant URL is missing",
        "Set the Home Assistant URL in Settings → Apps → Home Assistant, then try again.",
        lastStatus?.proxy_example || "",
        false,
      );
      return;
    }
    busy = true;
    $("configure").disabled = true;
    $("detail").textContent = "Saving the dashboard proxy…";
    try {
      await window.orqella.call("proxy.configure", {
        mount: "homeassistant",
        base_url: base,
        title: "Home Assistant",
        websocket: true,
        frame: true,
      });
      busy = false;
      await openDashboard();
    } catch (error) {
      busy = false;
      const text = String(error?.message || error);
      const hint = /permission/i.test(text)
        ? "Review 'node.proxy.manage:homeassistant' in Settings → Apps, then try again."
        : /unknown module API method/i.test(text)
          ? "This Orqella version does not support in-app proxy setup; use the manual mount below."
          : "Open Settings → Apps → Home Assistant → Settings to save it there.";
      showError(
        "Could not configure the dashboard proxy",
        `${text} ${hint}`,
        lastStatus?.proxy_example || "",
        true,
      );
    } finally {
      $("configure").disabled = false;
    }
  }

  $("configure").addEventListener("click", configureProxy);
  $("retry").addEventListener("click", openDashboard);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    if (!opened) return;
    opened = false;
    $("title").textContent = "Home Assistant closed";
    $("title").className = "";
    $("detail").textContent = "Open the dashboard again when you are ready.";
    $("actions").hidden = false;
  });
  window.orqella.ready((ctx) => {
    context = ctx;
    const auto = ctx.config?.auto_open !== false;
    if (auto) openDashboard();
    else {
      $("title").textContent = "Home Assistant";
      $("detail").textContent = "Open the dashboard when you are ready.";
      $("actions").hidden = false;
    }
  });
})();
