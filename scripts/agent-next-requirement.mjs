#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const root = path.resolve(import.meta.dirname, "..");
const configPath = path.join(root, "agent-loop.json");
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
const lockPath = path.join(root, ".git", "fitbros-agent-loop.lock");
const args = new Set(process.argv.slice(2));

function git(...gitArgs) {
  return execFileSync("git", gitArgs, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

function output(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

function fetchOriginBranch() {
  try {
    git("fetch", "--quiet", "origin", config.branch);
    return null;
  } catch (error) {
    return {
      action: "stop",
      reason: "remote_fetch_failed",
      message: error.stderr ? String(error.stderr).trim() : error.message,
    };
  }
}

function releaseLock() {
  if (fs.existsSync(lockPath)) fs.unlinkSync(lockPath);
  output({ action: "released", lockPath });
}

function acquireLock() {
  if (fs.existsSync(lockPath)) {
    const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    const ageMinutes = (Date.now() - Date.parse(lock.acquiredAt)) / 60000;
    if (Number.isFinite(ageMinutes) && ageMinutes < config.limits.lockStaleMinutes) {
      return {
        ok: false,
        reason: "another_agent_active",
        lock,
        ageMinutes: Math.round(ageMinutes),
      };
    }
    fs.unlinkSync(lockPath);
  }

  const lock = {
    acquiredAt: new Date().toISOString(),
    pid: process.pid,
    head: git("rev-parse", "HEAD"),
  };
  fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
  return { ok: true, lock };
}

function parseRequirements(markdown) {
  const matches = [...markdown.matchAll(/^## (REQ-\d+) - (.+)$/gm)];
  const result = new Map();

  matches.forEach((match, index) => {
    const start = match.index;
    const end = index + 1 < matches.length ? matches[index + 1].index : markdown.length;
    const body = markdown.slice(start, end);
    const statusMatch = body.match(/^\*\*Estado:\s*(.+?)\*\*/m);
    const status = statusMatch ? statusMatch[1].trim() : "sin estado";
    const nonAutomatable = [
      /no implementable por el agente/i,
      /requiere accion humana/i,
      /requiere acción humana/i,
      /requiere accion manual/i,
      /requiere acción manual/i,
      /condicion de parada del agente/i,
      /condición de parada del agente/i,
    ].some((pattern) => pattern.test(status) || pattern.test(body));
    result.set(match[1], {
      id: match[1],
      title: match[2].trim(),
      status,
      implemented: /\bimplementado\b/i.test(status),
      blocked: /\bbloqueado\b/i.test(status),
      pending: /\bpendiente\b/i.test(status),
      nonAutomatable,
      // NAT-H10 (2026-12-03): "Cliente: nativo" es trabajo del track nativo, no del loop web.
      nativeOnly: /\bcliente:\s*nativo\b/i.test(status),
    });
  });

  return result;
}

function selfTest() {
  const sample = [
    "## REQ-31 - Tecnologia invisible",
    "",
    "**Estado: pendiente PRIORITARIO.** Texto explicativo con **enfasis**.",
    "",
    "## REQ-32 - Cuotas",
    "",
    "**Estado: implementado.**",
  ].join("\n");
  const parsed = parseRequirements(sample);
  const req31 = parsed.get("REQ-31");
  const req32 = parsed.get("REQ-32");

  if (!req31 || !req31.pending || req31.status !== "pendiente PRIORITARIO.") {
    throw new Error(`REQ-31 status parse failed: ${JSON.stringify(req31)}`);
  }
  if (!req32 || !req32.implemented) {
    throw new Error(`REQ-32 status parse failed: ${JSON.stringify(req32)}`);
  }
  if (config.queue[0] !== "REQ-31" || !config.queue.includes("REQ-32") || !config.queue.includes("REQ-33")) {
    throw new Error("Requirement queue priority is invalid");
  }

  const manualSample = [
    "## REQ-49 - Legal",
    "",
    "**Estado: pendiente. Requiere accion humana; no implementable por el agente autonomo.**",
  ].join("\n");
  const manualReq = parseRequirements(manualSample).get("REQ-49");
  if (!manualReq || !manualReq.pending || !manualReq.nonAutomatable) {
    throw new Error(`Manual requirement parse failed: ${JSON.stringify(manualReq)}`);
  }

  const clientSample = [
    "## REQ-500 - Pantalla nueva",
    "",
    "**Estado: pendiente. Cliente: nativo.**",
    "",
    "## REQ-501 - Dominio",
    "",
    "**Estado: pendiente. Cliente: compartido.**",
  ].join("\n");
  const clientReqs = parseRequirements(clientSample);
  if (canAutoImplement(clientReqs.get("REQ-500")) || !canAutoImplement(clientReqs.get("REQ-501"))) {
    throw new Error("Client tag parse failed: nativo must be skipped, compartido must be taken");
  }

  return { action: "self_test_passed", parser: true, queue: true, clientTag: true };
}

function canAutoImplement(requirement) {
  return requirement.pending && !requirement.nonAutomatable && !requirement.nativeOnly;
}

function selectNext() {
  const branch = git("branch", "--show-current");
  const dirty = git("status", "--porcelain");
  const head = git("rev-parse", "HEAD");

  if (branch !== config.branch) {
    return { action: "stop", reason: "branch_mismatch", expected: config.branch, actual: branch };
  }
  if (dirty) {
    return { action: "stop", reason: "dirty_worktree", files: dirty.split("\n") };
  }

  const fetchError = fetchOriginBranch();
  if (fetchError) return { ...fetchError, branch, head };

  let upstream = "";
  try {
    upstream = git("rev-parse", `origin/${config.branch}`);
  } catch {
    return { action: "stop", reason: "origin_branch_unavailable", branch, head };
  }
  if (head !== upstream) {
    return { action: "stop", reason: "remote_ahead_or_diverged", head, upstream };
  }

  const requirementPath = path.join(root, config.requirementFile);
  const requirements = parseRequirements(fs.readFileSync(requirementPath, "utf8"));

  for (const id of config.queue) {
    const requirement = requirements.get(id);
    if (!requirement) return { action: "stop", reason: "requirement_missing", id };
    if (requirement.blocked) return { action: "stop", reason: "requirement_blocked", requirement };
    if (!requirement.implemented) {
      if (!requirement.pending) {
        return { action: "stop", reason: "unknown_requirement_status", requirement };
      }
      if (requirement.nonAutomatable) {
        return { action: "stop", reason: "requirement_requires_manual_action", requirement };
      }
      if (requirement.nativeOnly) continue;
      return {
        action: "implement",
        requirement,
        limits: config.limits,
        previousCommit: git("log", "-1", "--pretty=%H %s"),
      };
    }
  }

  if (config.continuousImprovement.includeUnlistedPendingRequirements) {
    const configured = new Set(config.queue);
    const discovered = [...requirements.values()]
      .filter((requirement) => !configured.has(requirement.id))
      .sort((a, b) => Number(a.id.slice(4)) - Number(b.id.slice(4)));

    for (const requirement of discovered) {
      if (requirement.blocked) return { action: "stop", reason: "requirement_blocked", requirement };
      if (canAutoImplement(requirement)) {
        return {
          action: "implement",
          requirement,
          discovered: true,
          limits: config.limits,
          previousCommit: git("log", "-1", "--pretty=%H %s"),
        };
      }
    }
  }

  return {
    action: config.continuousImprovement.auditWhenQueueIsComplete ? "audit" : "complete",
    reason: "queue_complete",
    limits: config.limits,
  };
}

function checkPublish() {
  const branch = git("branch", "--show-current");
  const dirty = git("status", "--porcelain");
  const head = git("rev-parse", "HEAD");

  if (branch !== config.branch) {
    return { action: "stop", reason: "branch_mismatch", expected: config.branch, actual: branch };
  }
  if (dirty) {
    return { action: "stop", reason: "dirty_worktree_before_push", files: dirty.split("\n") };
  }

  const fetchError = fetchOriginBranch();
  if (fetchError) return { ...fetchError, branch, head };

  const upstream = git("rev-parse", `origin/${config.branch}`);
  let parent = "";
  try {
    parent = git("rev-parse", "HEAD^");
  } catch {
    return { action: "stop", reason: "commit_parent_unavailable", head, upstream };
  }

  if (parent !== upstream) {
    return {
      action: "stop",
      reason: "remote_advanced_during_run",
      head,
      parent,
      upstream,
    };
  }

  return { action: "ready_to_push", head, parent, upstream };
}

if (args.has("--self-test")) {
  output(selfTest());
} else if (args.has("--release")) {
  releaseLock();
} else if (args.has("--check-publish")) {
  output(checkPublish());
} else {
  let lock = null;
  if (args.has("--acquire")) {
    const acquired = acquireLock();
    if (!acquired.ok) {
      output({ action: "stop", ...acquired });
      process.exitCode = 2;
    } else {
      lock = acquired.lock;
    }
  }

  if (process.exitCode !== 2) {
    const selection = selectNext();
    let lockReleased = false;
    if (selection.action === "stop" && lock && fs.existsSync(lockPath)) {
      fs.unlinkSync(lockPath);
      lockReleased = true;
    }
    output({ ...selection, lock, lockReleased });
  }
}
