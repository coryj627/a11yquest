import { hash, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { write } from './artifacts.mjs';
import { Problem } from './author.mjs';
import { unsafeGuestAction, wwwStart } from '../skills/a11yquest-playwright/scripts/interactive.mjs';
import { navigationBase } from '../skills/a11yquest-playwright/scripts/interactive-actions.mjs';
import { menuEvidence } from '../skills/a11yquest-playwright/scripts/menu-evidence.mjs';
import { observedContainers } from '../skills/a11yquest-playwright/scripts/discovered.mjs';
import { pinEffect } from '../skills/a11yquest-playwright/scripts/outcomes.mjs';
import { byRole, observe } from './observations.mjs';
import { capability, menuRequest, openingMenu, permitsSoleHeading, proposal, repeatedResult, requirements, resolve } from './intent.mjs';
import { confirmedStep, dispatch, filterEvidence, observeEffect, verifyTransition } from './interaction.mjs';
import { restriction } from '../skills/a11yquest-playwright/scripts/restricted-article.mjs';
import { actionText } from './guided.js';

const expired = 'This decision is no longer available. Review the current step.';
const limits = { commands: 64, repeats: 2, browserMs: 30000, sessionMs: 300000 };

// The trusted host supplies the browser and environment. The public server
// always supplies the pinned, offline guest browser. No caller supplies a
// selector, result, permission scope or browser options.
export function exploration(root, { address, open, environment, simulateCart, interactive: enabled, stylesheetRules, menuRule, onObservation, onComplete, cardTrial, filterProvider }) {
  let session, last;

  async function handle(action, data, disconnect, revision, interpretation) {
    if (action === 'explorepreview') {
      // The author may narrow a new public visit. An edit inherits its
      // original policy. No brief, provider or fixture can switch it.
      const selected = Object.hasOwn(data, 'restrictedArticle');
      if (Object.keys(data).length !== (selected ? 3 : 2) ||
          (selected && (data.restrictedArticle !== true || revision || interpretation || environment !== 'Public'))) {
        throw new Problem(expired);
      }
      const article = selected || revision?.parent.plan.articlePolicy === 1;
      if (article && interpretation) throw new Problem(expired);
      const url = address(data.url);
      if (article && unsafeGuestAction(new URL(url).pathname)) throw new Problem('Choose a public starting page.', 'url');
      const interactive = !article && enabled && (!revision || revision.parent.plan.guestPolicy === 2);
      if (revision?.parent.plan.guestPolicy === 2 && !interactive) throw new Problem('This revision needs interactive guest mode.');
      const route = requirements(data.brief, interactive || article ? url : undefined, revision?.retainPanel);
      if (!route.problem) Object.assign(route, capability(route, environment, simulateCart, interactive, article));
      // A lost preview response must not strand the draft for five minutes.
      // Only a local, unused preview may be replaced without an explicit stop.
      if (session?.unused()) await session.stop('cancelled');
      if (session) throw new Problem('Stop this exploration before starting another.');
      onObservation();
      session = start(url, route, revision, interpretation, interactive, article);
      return session.view();
    }
    if (['explorestatus', 'explorestop'].includes(action) && last && data.id === last.id) return structuredClone(last);
    if (!session) throw new Problem(expired);
    return session.handle(action, data, disconnect);
  }

  function start(url, route, revision, interpretation, interactive, article) {
    const edit = revision && { key: revision.parent.key, request: revision.request, digest: revision.digest };
    const id = randomUUID();
    const folder = join(root, 'exploration-' + id);
    const controller = new AbortController();
    const { signal } = controller;
    const options = { visit: id, samples: route.actions.map(a => a.value).filter(Boolean), signal };
    const landing = revision?.parent.plan.landing;
    let styles;
    if (interactive && stylesheetRules?.size) {
      const origins = new Set((landing ? [landing] : [url, wwwStart(url)]).filter(Boolean).map(s => new URL(s).origin));
      styles = new Map([...stylesheetRules].filter(([address]) => origins.has(new URL(address).origin)));
    }
    const mode = interactive ? { interactive: true, fetchPolicy: 1, storagePolicy: 1, scriptPolicy: 2, stylePolicy: styles?.size ? 2 : 1 } : {};
    if (article) Object.assign(mode, { articlePolicy: 1, coverage: restriction });
    if (interactive || article) {
      if (route.actions.some(a => a.kind === 'choice' || a.kind === 'launcher' || a.navigation?.area === 'page' || a.sealedPanel)) options.choices = true;
      options.requested = route.actions.map(a => a.name).filter(Boolean);
      for (const action of route.actions) {
        if (!action.navigation?.section && action.kind !== 'launcher') continue;
        const shorter = navigationBase(action.name);
        if (shorter !== action.name) options.requested.push(shorter);
      }
      if (route.actions.some(a => a.kind === 'check')) options.omitListTitles = true;
    }
    let authority;
    const soleHeading = permitsSoleHeading(route, environment);
    const [only] = route.actions;
    // A later page or an unrelated action cannot establish the effect of
    // missing data on this page. Never infer filtering from selection alone.
    if (interactive && !revision && route.actions.length === 1 && only.requireFilter) mode.xhrPolicy = 1;
    if (interactive && !revision && only?.kind === 'link' && only.navigation?.area === 'header') mode.evaluationPolicy = 3;
    const menu = interactive && !revision && menuRequest(route.actions);
    if (menu) mode.xhrPolicy = 3;
    if (menu && ['focus', 'hover'].includes(only.kind)) mode.menuWait = 1;
    const menuData = mode.menuWait && menuRule && [url, wwwStart(url)].includes(menuRule.page)
      ? menuRule.select(menu) : undefined;
    if (menuData) mode.menuDataPolicy = menuData.publicLinks ? 2 : 1;
    // Only an in-process evaluation fixture may supply a screened mapping.
    // No client request, model reply or stored journey can turn this on.
    const trial = interactive && !revision && route.tasks.length === 1 && route.actions.length === 1 &&
      only.requireFilter && route.tasks[0] === cardTrial?.source?.brief ? cardTrial : undefined;
    if (revision?.listSource) {
      const { landing, start } = revision.parent.plan;
      options.listEdit = { prior: revision.listSource, start: landing ?? start, name: only.name };
      if (interactive) options.requested.push(revision.listSource.control.name);
    }
    if (environment === 'Public' && route.actions.length === 1 && only.kind === 'link' && !only.navigation?.section && only.navigation?.area !== 'page') {
      options.linkName = only.name;
    }
    const counts = { requests: 0, blockedRequests: 0 };
    const steps = [], answers = [];
    const filterCounts = {};
    const context = { steps, simulateCart, interactive, article };
    const until = Date.now() + limits.sessionMs;
    let pending, busy, browser, evidence, parent, cause, alternatives, browserMs = 0, commands = 0;
    const timer = setTimeout(() => stop('expired'), limits.sessionMs);
    timer.unref();

    // Bind the bytes as they are written, before anything can be reopened for review.
    const files = {};
    function record(name, data) {
      const bytes = JSON.stringify({ id, at: Date.now(), ...data });
      write(join(folder, name + '.json'), bytes);
      files[name] = hash('sha256', bytes);
    }
    // A confirmed repeated result covers one line without another command.
    let cursor = 0;
    const current = () => route.actions[cursor];
    const view = () => structuredClone({ id, environment, url, ...mode, ...(interactive && { redirect: wwwStart(url) }), until, limits, browserMs, commands,
      tasks: route.tasks, forbid: route.forbid, stop: route.stop, confirmed: steps, answers,
      ...(interactive && revision?.listSource && { previousItem: revision.listSource.within.name }),
      ...(counts.withheldXHR && { withheldXHR: counts.withheldXHR, withheldFetches: counts.withheldFetches }),
      ...(counts.withheldBag && { withheldBag: counts.withheldBag }),
      remaining: route.actions.slice(cursor), ...pending.display });
    function offer(display, decision, filter) {
      pending = { display: { ...display, token: randomUUID() }, decision, filter };
      return view();
    }

    async function finish(reason, uncertain = false) {
      busy = true;
      clearTimeout(timer);
      onObservation();
      controller.abort();
      try { await browser?.close(); } catch { reason ??= 'unavailable'; }
      const interrupted = Boolean(reason);
      const { evaluationDelay, ...recorded } = counts;
      const result = { id, ...mode, status: interrupted ? 'interrupted' : 'complete', environment, url,
        tasks: route.tasks, forbid: route.forbid, stop: route.stop, answers, confirmed: steps,
        commands, browserMs, ...recorded, uncertain };
      if (interactive && context.initial) result.landing = context.initial.url;
      if (interrupted) {
        result.reason = reason;
        if (reason === 'ambiguousOutcome') {
          result.alternatives = alternatives;
          const index = route.tasks.findIndex(line => line.includes(route.stop));
          if (index >= 0) result.problemLine = index + 1;
        }
        result.stoppedAt = current();
        result.unreached = route.actions.slice(cursor + 1);
        if (evidence?.status === 'observed') {
          const { scope, headings, controls } = evidence.browserState.value;
          const main = headings.filter(h => h.level === 1);
          const pageName = main.length === 1 ? main[0].name : undefined;
          result.lastView = { name: scope.role === 'page' ? pageName : scope.name,
            role: scope.role, ...(!interactive && !options.linkName && { count: controls.length }) };
        }
      } else {
        result.candidate = { start: url, environment, conditions: ['Fresh guest session'], steps,
          stop: { after: steps.at(-1).path, forbid: route.forbid } };
      }
      try {
        if (commands) record('finished', interactive && !interrupted
          ? { ...result, styles: browser.guard.styles.pins, scripts: browser.guard.scripts.pins,
              ...(result.blockedEvaluation && { evaluationDigests: browser.guard.evaluationDigests }),
              ...(result.inlineStyles && { styleResponses: browser.guard.css.pins }),
              ...(result.withheldXHR && { xhrDigest: browser.guard.background.xhrDigest }),
              ...(result.withheldFetches && { fetchDigests: browser.guard.background.digests }) } : result);
      } catch {
        result.receiptMissing = true;
        result.status = 'interrupted';
        result.reason ??= 'storage';
        delete result.candidate;
      }
      // Explain this visit without turning its counts into replay requirements.
      if (evaluationDelay) result.evaluationDelay = evaluationDelay;
      if (Object.keys(filterCounts).length) result.filterCounts = filterCounts;
      last = result;
      session = undefined;
      if (result.status === 'complete') onComplete?.({ type: 'discovered', version: 1, visit: id, limits, files, ...mode,
        ...(edit && { edit }) });
      return structuredClone(result);
    }

    function stop(reason) {
      cause ??= reason;
      controller.abort();
      if (busy) return { id, status: 'stopping' };
      busy = true;
      return finish(cause);
    }

    function next(answer) {
      if (counts.blockedRequests && interactive) return finish('boundary', true);
      if (!current()) return finish();
      const intent = current();
      const previous = steps.at(-1);
      const result = repeatedResult(intent, previous, evidence);
      if (result) {
        return offer({ status: 'question', question: 'Does this line repeat the last result?', repeated: true,
          page: result.url, scope: result.scope, wording: intent.wording,
          choices: [{ choice: randomUUID(), step: previous }] }, result);
      }
      if (commands >= limits.commands) return finish('limit');
      const decision = resolve(intent, evidence, route, environment, previous, context);
      if (decision.reason) return finish(decision.reason);
      const { options, scope } = decision;
      const pageName = decision.headings.length === 1 ? decision.headings[0].name : undefined;
      const choices = options.map((_, index) => proposal(intent, decision, index));
      const step = choices[answer?.index ?? 0];
      if (counts.withheldBag && (unsafeGuestAction(menu.section) ||
          step.scopePath.some(scope => unsafeGuestAction(scope.name)))) return finish('permission');
      if (answer || choices.length === 1) {
        if (revision && !revision.matches(step, false, options[answer?.index ?? 0])) return finish('unrelated');
        const repeats = steps.filter(prior => isDeepStrictEqual(prior.control, step.control) &&
          isDeepStrictEqual(prior.within, step.within) && prior.input === step.input && prior.value === step.value);
        if (repeats.length >= limits.repeats) return finish('limit');
      }
      const repeat = route.actions.slice(0, cursor).some(a =>
        a.wording.toLowerCase() === intent.wording.toLowerCase() && (a.kind === intent.kind || a.line !== intent.line));
      if (!answer && (choices.length > 1 || repeat)) {
        if (interactive || article) return finish('indistinguishable');
        const question = repeat && choices.length === 1 ? 'Repeat this action?' : 'Which control did you mean?';
        // Keep the question's evidence separate from the rest of the visit.
        // Never carry a field value or a destination over from a prior step.
        onObservation({
          status: 'observed',
          browserState: { value: { url: decision.url, scope, headings: decision.headings, controls: options } },
          lastConfirmed: previous?.input === 'click' ? actionText(previous) : undefined,
          constraints: [route.stop, ...route.forbid.map(rule => 'Prohibited action — ' + rule)].filter(Boolean),
        }, intent.wording);
        // Only distinct, routine links can combine selection and permission.
        // resolve already requires enabled links and an exact same-origin URL.
        const canFollow = !repeat && !revision?.listSource && scope.role === 'page' &&
          choices.every(step => step.control.role === 'link' && step.input === 'click' && step.check === 'destination' &&
            !unsafeGuestAction(step.control.name) && !unsafeGuestAction(new URL(step.url).pathname) &&
            !unsafeGuestAction(step.within?.name ?? '')) &&
          new Set(choices.map(step => actionText(step).toLowerCase())).size === choices.length;
        return offer({ status: 'question', question, page: decision.url, pageName, scope, wording: intent.wording,
          ...(canFollow && { canFollow, soleHeading }),
          choices: choices.map(step => ({ choice: randomUUID(), step })) }, decision);
      }
      const previousItem = options[answer?.index ?? 0].sameListAs?.name;
      return offer({ status: 'review', step, scope, page: decision.url, pageName, soleHeading,
        ...(previousItem && { previousItem }) }, decision);
    }

    async function handle(action, data, disconnect, mapping = trial, followPermission) {
      if (action === 'explorestatus' && data.id === id && !busy) return view();
      // A response may still be in transit after the next token has been
      // issued. The session ID can stop work but never authorize an action.
      if (action === 'explorestop' && data.id === id) return stop('cancelled');
      if (!pending || data.token !== pending.display.token) throw new Problem(expired);
      if (action === 'explorestop') return stop('cancelled');
      if (busy) throw new Problem(expired);
      if (Date.now() >= until) return stop('expired');
      const { display, decision } = pending;
      const question = display.status === 'question';
      const sharing = display.status === 'filter';
      // A clarification from an older client or a model is never permission.
      const follow = action === 'explorefollow' && question && display.canFollow === true;
      const expected = sharing ? 'explorefilter' : question ? 'exploreanswer' : 'exploreallow';
      if ((!follow && action !== expected) || Object.keys(data).length !== (question ? 2 : 1)) return stop('permission');
      const index = question ? display.choices.findIndex(c => c.choice === data.choice) : 0;
      if (index < 0) return stop('permission');
      if (route.problem) return stop(route.problem);
      busy = true;
      if (!sharing) onObservation();
      const started = performance.now();
      const timeout = setTimeout(() => stop('timeout'), limits.browserMs - browserMs);
      const cancel = () => stop('cancelled');
      disconnect?.addEventListener('abort', cancel, { once: true });
      const permission = followPermission ?? randomUUID();
      if (interactive) authority ??= permission;
      const { step } = display;
      const intent = current();
      let phase, before, after, checked, reason, pin, offerFilter, suggestion;
      // Only the private after receipt can carry a failing stage. Keep
      // exception strings, selectors and browser logs out of the record.
      const transition = { stage: 'dispatch' };
      const checkTime = () => {
        if (Date.now() >= until) stop('expired');
        if (performance.now() - started >= limits.browserMs - browserMs) stop('timeout');
        signal.throwIfAborted();
      };
      const mark = name => {
        if (name === 'dispatch') checkTime();
        record(step.path + '-' + name, { permission, path: step.path });
        phase = name;
        if (name === 'dispatch') commands++;
      };
      try {
        if (disconnect?.aborted) cancel();
        signal.throwIfAborted();
        if (!browser) {
          mkdirSync(folder, { mode: 0o700 });
          record('started', { permission, ...mode, menuData, environment, url, route, limits, until, edit, interpretation });
          commands++;
          browser = await open(url, counts, signal, interactive, landing, styles, mode.xhrPolicy, menuData, route.actions.at(-2)?.nativeFrom, mode.evaluationPolicy, article);
          evidence = await observe(browser.page, options);
          browser.guard.confirm();
          context.initial = evidence.browserState.value;
          record('initial', { observation: evidence });
        } else {
          browser.guard.confirm();
          before = await observe(browser.page, options);
          signal.throwIfAborted();
          const live = display.repeated ? repeatedResult(intent, steps.at(-1), before)
            : resolve(intent, before, route, environment, steps.at(-1), context);
          if (!isDeepStrictEqual(live, decision)) {
            reason = 'changed';
            record(intent.path + '-changed', { observation: before });
          } else if (question) {
            const answer = { path: intent.path, line: intent.line, wording: intent.wording, step: display.choices[index].step };
            if (display.repeated) answer.repeated = true;
            record(intent.path + '-answer', { answer, observation: before, ...(follow && { followPermission: permission }) });
            answers.push(answer);
            evidence = before;
          } else if (interactive && filterProvider && !mapping && !revision && intent.requireFilter &&
              cursor === route.actions.length - 1 && !steps.some(s => s.filterList)) {
            const sample = await filterEvidence(browser.page, step, intent.wording);
            browser.guard.confirm();
            checkTime();
            if (sharing) {
              if (sample?.digest !== pending.filter.digest) reason = 'changed';
              else {
                const input = { token: pending.filter.token, ...sample.source };
                const reply = await filterProvider('filtersend', input, signal);
                if (reply[0]) suggestion = { ...reply[0], digest: sample.digest };
                else reason = 'filterUnclear';
              }
            } else if (sample) {
              const { token, ...review } = await filterProvider('filterpreview', sample.source);
              offerFilter = { token, review, digest: sample.digest };
            }
          }
          if (!reason && !sharing && !question && !offerFilter) {
            if (step.effect) pin = await pinEffect(browser.page, step, byRole);
            await observeEffect(browser.page, step, before, false, pin);
            record(step.path + '-before', { permission, authority, step, observation: before });
            if (menu && !steps.length && openingMenu(menu, mode.menuWait, counts.withheldXHR || menuData, context.initial, step)) {
              browser.menu = menuEvidence(browser.page, byRole, observedContainers, menu);
            }
            // Compare the live pair before clicking. Keep the old digest
            // local to this dispatch, outside the new plan and its ZIP.
            const previousPanel = step.sealedPanel && revision?.parent.plan.steps.at(-1).sealedPanel;
            const action = previousPanel
              ? { ...step, [revision.replacePanel ? 'replacesPanel' : 'sealedPanel']: previousPanel } : step;
            const baseline = await dispatch(browser, action, steps.at(-1), signal, mark, before, intent, mapping);
            after = await verifyTransition(browser, step, options, pin, transition, soleHeading, baseline);
            if (browser.menu) {
              Object.assign(after, await browser.menu.after(step));
              browser.guard.confirm();
            }
            transition.stage = after.status === 'observed' ? 'confirmation' : 'observation';
            checked = confirmedStep(before, after, step, intent, parent, soleHeading);
            if (revision) {
              transition.stage = 'revision';
              const observed = live.options.length === 1 ? live.options[0] : undefined;
              if (!revision.matches(checked, true, observed)) reason = 'unrelated';
            }
          }
        }
      } catch (error) {
        if (error.name === 'TimeoutError') transition.timedOut = true;
        if (error.message === 'ambiguousOutcome') {
          reason = 'ambiguousOutcome';
          alternatives = error.alternatives;
        } else if (error instanceof Problem) reason = sharing ? 'filterFailed' : 'filterUnavailable';
        else if (['launcher', 'modal', 'dismiss', 'dismissed', 'choiceState', 'choiceScope', 'filterMissing', 'filterUnconfirmed', 'menuStart', 'menuOpen', 'menuArrival',
          'menuAmbiguous', 'menuMissing', 'menuChanged', 'menuLate'].includes(error.message)) reason = error.message;
        else if (phase || error.message === 'unconfirmed') reason = 'unconfirmed';
        else reason = browser ? 'changed' : 'unavailable';
      } finally {
        await pin?.dispose().catch(() => {});
        clearTimeout(timeout);
        disconnect?.removeEventListener('abort', cancel);
        browserMs += Math.ceil(performance.now() - started);
      }
      reason = cause ?? (Date.now() >= until ? 'expired' : browserMs >= limits.browserMs ? 'timeout' : reason);
      if (interactive && counts.blockedRequests) reason = 'boundary';
      if (step && phase) {
        try { record(step.path + '-after', { permission, step, phase, observation: after, reason, ...((reason || transition.menuOpening) && { transition }) }); }
        catch { reason ??= 'storage'; }
      }
      if (after?.filter && (!reason || reason === 'filterUnconfirmed')) {
        const { total, expected, visible, retained } = after.filter;
        filterCounts[step.path] = { total, expected, visible, retained };
      }
      if (reason) return finish(reason, Boolean(phase || (display.status === 'start' && counts.requests)));
      if (checked) {
        if (checked.check === 'dialog') parent = before.browserState.value;
        evidence = after;
        steps.push(checked);
      }
      if (checked || display.repeated) cursor++;
      busy = false;
      if (offerFilter) {
        const { token, review, digest } = offerFilter;
        return offer({ ...display, status: 'filter', review }, decision, { token, digest });
      }
      // The share token authorizes only the reviewed transfer. Resume with
      // a fresh observation under the original grant, even after a fast reply.
      if (suggestion) {
        const resumed = offer({ status: 'review', step }, decision);
        return handle('exploreallow', { token: resumed.token }, disconnect, suggestion);
      }
      const result = next(question && !display.repeated ? { index } : undefined);
      // Spend the explicit choice on this exact link only. Reuse the usual
      // review checks and re-observe again immediately before dispatch.
      if (follow && result.status === 'review') {
        if (!isDeepStrictEqual(result.step, display.choices[index].step)) return stop('changed');
        return handle('exploreallow', { token: result.token }, disconnect, mapping, permission);
      }
      // Only the host sees these single-use command tokens. Each iteration
      // re-observes the next target and spends the same visit's time budget.
      if (interactive && result.status === 'review') return handle('exploreallow', { token: result.token }, disconnect);
      return result;
    }

    offer({ status: 'start', step: { input: 'goto', url }, problem: route.problem, problemLine: route.problemLine });
    return { handle, view, stop, unused: () => !busy && !commands };
  }
  return { handle, address, active: () => Boolean(session), close: () => session?.stop('cancelled') };
}
