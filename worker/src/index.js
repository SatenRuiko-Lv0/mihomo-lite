const UPSTREAM_REPO = "MetaCubeX/mihomo";
const TARGET_REPO = "SatenRuiko-Lv0/mihomo-lite";
const WORKFLOW_FILE = "build.yml";
const WORKFLOW_REF = "main";
const UA = "mihomo-lite-sync-worker/1.0";

async function fetchVersion(url) {
  const sep = url.includes("?") ? "&" : "?";
  const resp = await fetch(`${url}${sep}_=${Date.now()}`, {
    headers: { "User-Agent": UA, "Cache-Control": "no-cache" },
    redirect: "follow",
  });
  if (!resp.ok) {
    if (resp.status === 404) return "";
    throw new Error(`HTTP ${resp.status} for ${url}`);
  }
  return (await resp.text()).trim();
}

async function checkVersions() {
  const [upRelease, myRelease, upAlpha, myAlpha] = await Promise.all([
    fetchVersion(`https://github.com/${UPSTREAM_REPO}/releases/latest/download/version.txt`),
    fetchVersion(`https://github.com/${TARGET_REPO}/releases/latest/download/version.txt`),
    fetchVersion(`https://github.com/${UPSTREAM_REPO}/releases/download/Prerelease-Alpha/version.txt`),
    fetchVersion(`https://github.com/${TARGET_REPO}/releases/download/Prerelease-Alpha/version.txt`),
  ]);

  const needRelease = Boolean(upRelease) && upRelease !== myRelease;
  const needAlpha = Boolean(upAlpha) && upAlpha !== myAlpha;
  let channel = null;
  if (needRelease && needAlpha) channel = "all";
  else if (needRelease) channel = "release";
  else if (needAlpha) channel = "alpha";

  return { upRelease, myRelease, upAlpha, myAlpha, needRelease, needAlpha, channel };
}

async function dispatchBuild(token, channel) {
  const url = `https://api.github.com/repos/${TARGET_REPO}/actions/workflows/${WORKFLOW_FILE}/dispatches`;
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${token}`,
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": UA,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ref: WORKFLOW_REF,
      inputs: { channel, force: "false" },
    }),
  });
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`Dispatch failed: HTTP ${resp.status} ${body}`);
  }
}

export default {
  async scheduled(event, env, ctx) {
    const status = await checkVersions();
    if (!status.channel) {
      console.log(
        `[mihomo-lite] up-to-date: release=${status.myRelease}, alpha=${status.myAlpha}`
      );
      return;
    }

    if (!env.GH_TOKEN) {
      throw new Error("Missing GH_TOKEN secret in Cloudflare Worker environment");
    }

    console.log(
      `[mihomo-lite] update detected (channel=${status.channel}): ` +
        `release ${status.myRelease} -> ${status.upRelease}, ` +
        `alpha ${status.myAlpha} -> ${status.upAlpha}`
    );
    await dispatchBuild(env.GH_TOKEN, status.channel);
    console.log(`[mihomo-lite] dispatched ${WORKFLOW_FILE} (${status.channel}) successfully`);
  },

  async fetch(request, env, ctx) {
    try {
      const status = await checkVersions();
      return new Response(
        JSON.stringify(
          {
            inSync: !status.channel,
            pendingChannel: status.channel,
            release: { upstream: status.upRelease, mine: status.myRelease },
            alpha: { upstream: status.upAlpha, mine: status.myAlpha },
          },
          null,
          2
        ),
        { headers: { "content-type": "application/json; charset=utf-8" } }
      );
    } catch (err) {
      return new Response(
        JSON.stringify({ error: err?.message || String(err) }, null, 2),
        { status: 500, headers: { "content-type": "application/json; charset=utf-8" } }
      );
    }
  },
};
