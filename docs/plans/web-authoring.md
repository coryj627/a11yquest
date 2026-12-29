# Author a journey on this computer

[Issue #16](https://github.com/coryj627/a11yquest/issues/16) · [Accessible web authoring](https://github.com/coryj627/a11yquest/milestone/5) · [Delivery register](README.md) · [Interface specification](specs/web-authoring.md) · [Privacy controls](specs/privacy-and-execution.md)

## Try it

The person who set up a11yQuest is called the operator. Open the private link they gave you in a browser on the prepared computer. **Help** explains what leaves the computer. **Saved journeys** lists every approved version. Both dialogs close with Escape.

For a new public URL, [explore a new site](#explore-a-new-site). For a prepared site, follow the five stages below.

1. **Describe.** The address and steps start empty. Choose **Use Story pitch example** to fill both fields, or enter your own steps for a prepared site. Use public test data and press Enter between actions. For a guided choice, change the second line to “Change Topic” and choose **Review plan**. Select the intended topic and choose **Apply choice**. If none matches, go back and edit the brief. Nothing has visited the site.
2. **Review plan.** Check the starting point, each control, the result to observe, where to stop and what to avoid. Approval saves the version locally. You can leave now and return later.
3. **Run journey.** Decide separately whether to allow one Playwright visit. The website can record activity. An account visit also sends the prepared test credentials to the configured site. Consequential actions require their own approval and are unavailable in this interface. You can skip execution and export an unexecuted version.
4. **Results.** Check confirmed actions, the first unconfirmed action and any remaining steps. When a reader route is available after a completed browser run, review and allow one separate Guidepup Virtual visit. A later attempt never replaces the original. To revise, change “Media request” to “Product question”, review the differences and save the new version. No permission carries over.
5. **Export.** Choose **Review export**. Check the ZIP filename, route, sample data, files and omissions. Choose **Download journey ZIP** only if the contents are suitable for the recipient. This saves one revision. You decide whether to share it.

Use Tab and Shift+Tab to move, Enter or Space to activate a button and arrow keys to choose a radio option. The skip link takes you to the current heading. A field error links back to the field. **Previous errors** retains messages for this page session. Saved run interruptions remain with their revision after restart.

## Name a journey

For a prepared site or a new site, enter up to 100 characters in **Journey name (optional)** after the steps. A short label such as “Meadow North” can help you find a journey later. Leave the field blank to use the prepared site label or the site’s domain. You can change the name while editing the first draft. Choosing an example keeps your name.

Check the name and revision near the heading during review. Once you save, the name stays with the journey through later revisions. In **Saved journeys**, use the name, revision, site and steps to choose a version. **Review export** shows the private name alongside the separate ZIP filename.

Anyone with access to the local workspace can see the name. Leave out secrets and personal details. The [name field](specs/web-authoring.md#private-journey-names) stays out of site visits, AI requests, scripts, reader evidence and downloads. Anything you repeat in the instructions follows the usual sharing rules for instructions.

## Explore a new site

Use a public site you have permission to visit. The default browser can follow a link, focus or hover over a link or button, expand a button, change a checkbox, select a choice under a heading and open a dialog from a named button. It can also check a simple dismissal. You can save a verified plan and download one version. Playwright can run it. Screen reader scripts are unavailable for new sites.

For a journey that follows a link to a list and then opens one article, you can [choose restricted mode for an article](#follow-two-links-to-an-article). The usual guest mode stays selected unless you choose this option or the operator changes the default.

For a [final expansion](specs/guided-discovery.md#final-expansion-with-requests-blocked) such as “Expand Billing history”, review what the browser can do. It must find one button that opens its own hidden section. The browser blocks further requests before pressing it and stops after checking the section. It cannot fill in or submit billing information.

To [change that final section](specs/guided-discovery.md#changing-the-final-section), open **Revise journey** and name the new section. For example, “Expand Public records instead of Billing history.” Check both section names before allowing the visit. The browser must find the new section on the same page and block further requests before opening it. The original stays saved.

If you know the link name, you can say “Go to Exhibits”. Review will show that the guest will look for one link with that name on the current page. If another control could match, the guest stops. Keep any location you care about in the instructions.

You can also say “Go to Guides, find Alpine Trails and open the article.” Review should list two links in order, “Guides” and “Alpine Trails”. The guest will look for the title on the Guides page. It won’t type into a search box.

For a link in the [header navigation](specs/guided-discovery.md#header-navigation), try “Go to Exhibits using the header navigation”. Check the name and location before allowing the visit. If the page does not identify that area or has several matching links there, the browser stops. Put the starting address in the address field. You can also repeat it at the start of your instructions.

For [sidebar focus or hover](specs/guided-discovery.md#sidebar-focus-and-hover), try “Focus on Poetry in the sidebar” or “Hover over Poetry in the sidebar”. The browser checks for one matching link or button in a sidebar identified by the page. It stops if it cannot verify that location. If the words “in the sidebar” belong to the control's name, put the entire name in quotation marks.

A [link name](specs/guided-discovery.md#literal-navigation-names) can end with a word like “Dialog”. If you mean a link, include its full name, section and navigation area. For example, “Activate Calendar Dialog under Widgets in the side navigation”. Review the whole name. The browser stops if it cannot verify that location or another control could match. If you need a dialog to open, keep that requirement.

For a button labelled “Preview Dialog”, try “Activate Preview Dialog”. If that is where you want to finish, you can add “Stop when the dialog opens”. The browser checks that the [button opens its own dialog](specs/guided-discovery.md#dialog-launchers) and that keyboard focus moves inside. It stops there unless you ask for another action.

If the next step is “Activate Proceed”, keep that line. You can add “Stop when the dialog closes”. The browser will press the named button only if it can verify that the button [just closes the dialog](specs/guided-discovery.md#dialog-dismissal). It checks that focus returns to the opening button. The browser blocks site scripts on that page, so some dialogs will be unavailable. It stops before an uncertain action, consent, form submission or confirmation. Keep your original task if that happens.

For a [choice under a heading](specs/guided-discovery.md#choices-under-headings), try “Pick Compact under the Layout heading”. If that’s where you want to finish, you can add “Stop when Compact is selected”. Check both names in the review. The browser looks for one matching tab, radio button or checkbox in the section labelled by that heading. It stops if it can’t tell which section the choice belongs to or verify that the selection changed.

A site can use [temporary browser storage](specs/guest-permissions.md#disposable-guest-storage) to remember a choice as you move between pages. Each new guest visit and test run starts empty. The browser discards that storage when you finish or stop, including after an error. It stays out of the ZIP. The site may still record your visit.

While the first page opens, the browser may [block background requests](specs/guest-permissions.md#blocked-background-reads) for more data. For some requests it can still check your steps. Review the number blocked and keep in mind that some content may be missing. A new run must block the same requests and verify your steps again. A request for more data caused by your action stops the visit.

If the browser says a [request address matched a protected action](specs/guest-permissions.md#request-path-diagnostics), the site may have asked for data while the page was opening. For example, a site may request shopping bag information before you touch a menu. The browser blocks that request before sending it. The address alone cannot tell you whether the request would change the bag. Earlier requests may have reached the site. Check the first unconfirmed instruction and keep your intended steps.

If the page asks for a [script from outside the allowed site](specs/guest-permissions.md#script-outside-the-allowed-site), the browser stops before sending that script request. The page itself may already have loaded. The missing script could change how the page works. Keep your steps as written and check the first unconfirmed instruction.

If a11yQuest [blocks a response](specs/guest-permissions.md#guest-response-diagnostics), it has sent the request. The message identifies the kind of file and why the browser stopped before using it. A site can mark a [stylesheet](specs/guest-permissions.md#inline-stylesheet-disposition) or an [external script](specs/guest-permissions.md#inline-disposition-on-external-scripts) for use within the page. The guest checks that the original page listed the file. It can also use [one extra script per page](specs/guest-permissions.md#direct-script-imports) when a listed script names it directly and the browser verifies the exact request on the same site. A separate run must verify the same page and files again. If the site also suggests a [filename](specs/guest-permissions.md#matching-stylesheet-filenames), it must be a simple name that matches the requested file exactly. The guest ignores the display instruction and saves no file. A different name, extra instructions or a download request stop the visit. Keep your steps. You don’t need to rewrite them to fix a file restriction.

If a [stylesheet fails to load](specs/guest-permissions.md#stylesheet-request-stages), the message explains how far the request got. A stylesheet tells the browser how to display a page. A lookup or connection failure means the browser did not send that file request. Even when your computer finishes sending a request, it may receive no reply. Earlier requests may already have reached the site. Keep your instructions and share the message with the person who set up a11yQuest if you need help.

If the browser [stops while checking scripts](specs/guest-permissions.md#script-verification-timing), look for the first unconfirmed action. A script may still be loading, or the page may have requested it again or after the checks ended. The browser stops even if a control is visible because the unfinished script could still fail. On a separate run, the message can also tell you whether a saved script was missing or its response differed. You can share the message without finding the file or rewriting your instructions.

If the guest [cannot verify a script](specs/guest-permissions.md#script-source-diagnostics), look for the first unconfirmed instruction. The message explains what the browser could check on the original page. It may also tell you [what requested the file](specs/guest-permissions.md#script-request-initiators), such as code in the page or a script loaded earlier. When the browser can [identify the operation](specs/guest-permissions.md#script-loading-operations), it can explain how the script tried to load the file. For example, a script may have tried to [add an element to the page](specs/guest-permissions.md#script-insertion-evidence). If the browser [keeps a new script from running](specs/guest-permissions.md#recovery-with-a-script-withheld), it may have to stop even when you can see a link. It cannot confirm that the page will work without the script. Keep your instructions as written. Open **Script check details** for the technical explanation, including [where the file address came from](specs/guest-permissions.md#script-addresses-supplied-through-parameters). Even when the address matches, the browser can stop if it cannot confirm which element requested the file. A page can ask the browser to load a file early without giving it a matching instruction to run the script. The browser stops before using that response. You can share the explanation with the person who set up a11yQuest. You don’t need to find the file yourself.

If a [browser operation stops the visit](specs/guest-permissions.md#guest-operation-diagnostics), the explanation separates what the browser saw from messages the page can send. For example, the browser may report that it blocked the page from running text as code. That restriction applies even if the page appears to work. A [single attempt can trigger more than one report](specs/guest-permissions.md#comparing-evaluation-reports). You do not need to diagnose the code. Keep your original steps and share the explanation with the person who set up a11yQuest.

When you start a new journey with a link in the header navigation, the guest can [check your route after up to two verified blocks](specs/guest-permissions.md#recovery-after-distinct-evaluation-refusals) while the first page opens. The code stays blocked. Two reports must come from different places in the code. A repeat, an unclear report or a third report stops the visit.

Sometimes the browser reports a block before all its confirmations arrive. The guest can [wait briefly for those confirmations](specs/guest-permissions.md#matching-delayed-evaluation-reports) before your first action. If a confirmation is still missing, the message tells you which one. You can keep your original instructions. A later run checks the reports again in a fresh session.

The guest still has to find your link in the header, open the right page and check every remaining step. Other features may be missing. You’ll see how many blocks the guest verified before you save. A separate run must verify the same blocks in order and check each step again. All earlier saved journeys keep their original limits.

For a journey that starts by opening a top navigation menu and following a link under a named section, a11yQuest may [continue with the shopping bag request blocked](specs/guest-permissions.md#blocking-a-shopping-bag-request-during-menu-setup). The bag may be missing or out of date. The browser still has to see the menu open, find the requested link in the right section and verify the page it opens. A new run must block the same request and check each step for itself. Shopping bag actions remain blocked.

If you ask to move focus to a link or hover over it, a11yQuest can [check the link without opening it](specs/guest-permissions.md#focus-and-hover-on-protected-links) even when its address is protected. The plan says when the link must stay unopened. Its address is in the private ZIP so the next run can check the same link. If the menu stays closed or the next link is missing, the visit stops. The browser will never click the opener to try to make the menu appear.

For a new journey that starts with focus or hover in the top navigation, name the section containing the link you want to follow. The browser can [wait up to three seconds](specs/guest-permissions.md#bounded-menu-opening) for that section and link to appear together. It moves focus or the pointer once. If the menu changes, more than one link matches or the wait ends too soon, it stops before following a link. Check the section and link names in the menu you see. A separate run checks the opening again even if it takes a different amount of time.

If **Visit limits** mentions a [reviewed menu file](specs/guest-permissions.md#operator-reviewed-menu-file), the person who set up a11yQuest has checked a specific file for that page. **Allow exploration** includes one request for it while the page opens. You won’t need to enter anything extra. A missing or changed file stops the visit. A new run checks the same file and verifies that your menu opens and the link leads to the right page.

If the notice says [changing menu](specs/guest-permissions.md#changing-menu-data), the same decision covers one menu request. Other links can appear, disappear or move within a list the person who set up a11yQuest has reviewed. Your link must still appear in the requested section and lead to the same page. An unfamiliar entry or a missing link stops the visit. Keep your instructions and ask the person who set up a11yQuest to check the menu.

If the browser says it [cannot verify that the page works without the data](specs/guest-permissions.md#xmlhttprequest-recovery), it stops. For example, a filter may let you check a box while leaving the list unchanged. Keep your intended steps. Review the first unconfirmed instruction and any earlier activity before trying again. This message alone does not establish a site defect.

If your entire journey is one filter on the first page, a11yQuest may still be able to [check which visible items remain](specs/guest-permissions.md#one-filter-after-a-denied-xmlhttprequest) after blocking a request. The starting list may be incomplete. For example, a filter might keep every woodland trail you can see while other trails never loaded. Review that limitation before saving or sharing the ZIP. A new run must block the same request and check the items it sees for itself.

If you start by opening a top navigation menu and choosing a link under a named section, a11yQuest can [check that part of the menu](specs/guest-permissions.md#verifying-a-menu-after-a-denied-xmlhttprequest) after blocking a request. For example, “Focus on Field notes in the top navigation” followed by “Follow Sea birds under Coast” asks the browser to check that Coast opens, the Sea birds link appears there and the Sea birds page opens. Other menu items may be missing. Each new run must block the same request and verify those steps again before continuing.

**Checking a box and filtering results.** If you write “Check the box for Woodland”, review whether the plan verifies only the selection or also checks [which items remain](specs/guest-permissions.md#visible-filter-results). When the results matter, you can write “Filter by Woodland” as its own instruction. The browser looks for the named checkbox and uses the labels on the page. You do not need to list items or predict a count.

For example, two of three visible trails might be labelled Woodland. Review shows how many matches stayed in the list. Keeping two trails is insufficient if one is the wrong trail. If the browser cannot tell which items should stay, a filter request stops. A saved filter checks the items visible at the start of each run, even if the site has changed its catalogue. It cannot tell whether any items were missing before the visit.

**When the page leaves the list unclear.** A new journey ending with a filter may pause before checking the box. If AI is set up, you may see [a suggestion request](specs/ai-context.md#filter-suggestions-in-guest-authoring). Check the recipient, your filter instruction, the page labels, counts and limits. **Return without sharing** ends the visit and keeps your draft. **Send once for a suggestion** shares the displayed request. The browser continues the same visit if it has enough evidence.

At **Review your new plan**, read **What AI suggested** and **What the browser verified**. For example, “Paved” may describe a trail or its parking area. Even a perfect match for paved parking could be wrong for your task. Check the list and the detail before you save. Choose **Edit brief** to keep your words and leave the plan unsaved if either is wrong. A fresh visit is needed to check any change. The suggestion does not carry over.

**Reading the results.** The review, saved plan and export preview show which guest mode checked the journey. Interactive mode allows some page scripts. Restricted mode blocks page scripts and can only follow links. [Turning off scripts](specs/guest-permissions.md#comparing-link-navigation-with-and-without-scripts) can change where a link goes, even if the heading looks the same.

**Verified by click** means the browser clicked that control and checked what happened. A link can open this way even when Tab skips it or Enter does nothing. The [local reader handoff](specs/discovered-revisions.md#guest-mode-and-activation-evidence) leaves keyboard access and screen reader results unmeasured.

If you see **Some actions are unavailable**, no page has opened. The list shows where a11yQuest recognized a request to move focus, hover or change a checkbox. Keep those instructions if they matter to your task. **Edit brief** returns to the affected line. Replacing one of these actions with a click would change the journey.

1. **Describe.** Enter a public domain or the full HTTPS address for a particular page. The app adds HTTPS to a domain and shows you the address before visiting. Leave out sign-in details, private information and queries. Give a short goal such as “Open News” or write numbered steps, one action per line. Include any restrictions and stopping point. Choose **Review new site** for local review or [ask for help interpreting your wording](#review-an-ai-interpretation) before visiting. Both previews stay on this computer.
2. **Review visit.** Check the starting address, your request, the limits and what will be recorded. **Decline visit** returns to your draft without contacting the site. Edit your steps if needed, then choose **Review new site** again. **Allow exploration** starts one visit immediately in a fresh, signed-out browser for the steps shown. The site sees your network address and requests for pages, scripts, styles and any [static](specs/guest-permissions.md#operator-reviewed-menu-file) or [changing](specs/guest-permissions.md#changing-menu-data) menu file listed in the visit limits. A stylesheet listed by the page may include a [short version number](specs/guest-permissions.md#verified-stylesheet-versions). If review mentions [settings checked by the person who set up a11yQuest](specs/guest-permissions.md#operator-reviewed-stylesheets), the page can also load the exact stylesheet they verified for a theme or display setting. The same decision covers it. If review says the browser may [block a stylesheet](specs/guest-permissions.md#withheld-stylesheets), it can continue without that file while it checks your steps. Other unsupported stylesheet parameters stop the visit. A starting redirect is allowed only to the exact address shown.
3. **Explore.** The browser checks each step as it goes. Use **Stop exploring** at any point. It stops automatically if the next control is unclear, the outcome cannot be verified or the site tries to go outside the visit limits. A request already sent cannot be recalled. Review the first unconfirmed step before trying again.
4. **Review plan.** If a page used an [older JavaScript label](specs/guest-permissions.md#javascript-media-types) or a script marked for use within the page, replay will check the same external scripts on that page. A script error stops the visit. If the site marked a stylesheet for display within the page, replay checks that page’s stylesheets and stops if they change. If the browser blocked a stylesheet, the page layout and available controls may differ from your usual visit. The results apply to this view. Replay must block the same files on the same pages and check each action again. Compare your original wording with the actions, values, verified results, instructions to avoid and stopping point. **Approve and save plan** keeps this version and its evidence privately on this computer. Saving makes no visit.
5. **Saved journey.** Check the revision number. The browser already explored your steps. No separate test has run. You can finish here and return through **Saved journeys**. Choose **Revise journey** to change the latest version or **Review export** to check the actions, sample values, ZIP name, files and omissions. **Download journey ZIP** saves just this revision. It sends nothing to your team.

If the [site denies the guest access to the starting page](specs/guest-permissions.md#denied-starting-page), the browser requested that page and stopped before trying your steps. Check the starting address. A different description of the steps cannot grant access. The app keeps your wording available to edit and does not automatically retry.

**Optional test.** Choose **Review Playwright run** to check the plan and addresses. **Back to saved journey** leaves the site untouched. **Allow one run** opens a fresh guest session to try the entire saved route once. The site may record the visit. Replay uses no AI. Results show the confirmed steps, where the browser stopped and what remains untested. Each attempt keeps its own result.

For example, try “Focus on Trails in the top navigation, activate Maps under Walking, then check the box for Paved.” The browser needs an identifiable navigation area, a named section and a real checkbox. It will keep the requested method. A stopped visit can mean a site needs a resource the browser cannot load. If a stylesheet with a version or display setting changes after you save the journey, replay stops before using the affected page. Review the journey again to check the new layout. It does not establish a website defect.

If the operator uses [restricted mode](specs/guest-permissions.md#interactive-guest-journeys), **Allow starting visit** opens only the first document. Scripts, other files and redirects stay blocked. If you see a [choice of links](specs/guided-discovery.md#one-decision-for-a-link), check the label, address and expected result. Selecting an option leaves the page untouched. **Follow selected link once** opens it immediately. **Apply choice** only answers a question. If you see a separate review, **Allow this action** permits just that step. **Stop exploring** ends the visit.

If the app cannot verify the saved plan, **Start a separate review** leaves the original files in place. Check the address and wording again. If the plan itself is unreadable, enter them again or ask the person who set up a11yQuest to restore the original files. See [how approval and replay work](specs/discovered-replay.md).

For a link, try “Open Winter catalog. Stop when its main heading appears. Do not interact with that page.” You do not need to know the heading in advance. If the words matter, you can say “Stop when the main heading reads Winter catalog.” If the heading differs from the link, put it in double quotes. For example, `Follow Read atlas. Stop when the main heading reads “Atlas archive”.` When you change the link, check the revised heading and restrictions before allowing a visit. [How the app checks arrival](specs/observed-interactions.md#stop-on-arrival).

If “The News heading appears” repeats a check the browser already verified, you can explicitly keep that check and count the line as the same result. Your original line stays in the review. If you meant something else, choose **Edit brief**. Keep any requirement that has not been verified.

On a controlled test site, describe the result you want in everyday words. For example, “Expand More. Stop when the hours appear.” If both morning and evening hours appear, the app lists the headings and stops. Choose **Edit brief**, name the hours you meant and review a fresh visit. You do not need to write a test. A simulated cart requires separate permission from the person running the isolated test site. Public visits still support links only.

During a question, **Review AI request** is optional. Check the last confirmed action, page heading, where to stop and what to avoid when shown. Inspect the [recipient, limits and exact text](#request-a-first-step-suggestion). **Return without sharing** keeps your choice. Sending the request cannot choose a control for you.

If exploration stops, read the first unconfirmed instruction and anything still to do. **Edit brief** returns to the relevant line. Correct the wording and review a fresh visit. Earlier choices may appear as reminders. You decide again. A missing control or uncertain result alone does not establish a website defect. See [how the guided review was checked](specs/guided-discovery.md#verification).

### Follow two links to an article

After entering a public address, select **Use restricted mode for an article**. Give both link names in order. For example, “Go to Guides, find Alpine Trails and open the article.” The browser looks for an existing link. It cannot search the site, fill in a form or open a menu.

**Limited coverage** means that page scripts and linked stylesheets stay blocked. That can change the layout, which controls appear, where links lead and whether the keyboard works. A verified click says nothing about access with Tab, Enter or a screen reader. The app never switches to this mode by itself after an interrupted visit.

1. Choose **Review new site**. Check the two steps. **Return without visiting** keeps your wording and selection. **Allow starting visit** opens just the starting page.
2. Review each link, address and expected result before choosing **Allow this action**. If the browser cannot verify the link or arrival, the journey stops.
3. Check the plan. **Approve and save plan** saves this revision. An optional Playwright run needs its own permission.
4. To change the article, choose **Revise journey** on the latest version. For example, “Open Forest Trails instead.” **Review change** stays local. The first link and browser mode stay the same. Review and allow the visits again before saving.
5. Choose **Review export** on the version you want. Its ZIP name begins with `limited-` and includes the revision number. The warning travels with it. [Replay checks both links and destinations again](specs/restricted-article-authoring.md#verification).

## Review an AI interpretation

For a new site, you can write instructions in your own words. For a saved journey, describe what to change. Use only public or sample data. To continue without sharing, use **Review new site** or **Review change**.

1. Choose **Review AI interpretation**. No page needs to be open. Read your wording, earlier choices, any relevant approved steps and the browser limits. Check who would receive this information, the cost and the exact text. The person who set up a11yQuest can help if the service is unavailable.
2. Choose **Return without sharing** to keep editing. **Send once for a suggestion** shares the reviewed text with that provider. The app keeps a private copy of your wording and the checked suggestion on this computer. Stopping a request cannot recall text already sent.
3. Compare each proposed part with the words beside it. For example, “Enter Blue for Team and North for Site” should show two entries. Check the order, method, values, anything forbidden and where to stop. If the app asks a question, choose **Edit brief** or **Edit change**. It selects the unclear words. Clarify them and review again. Each new request needs your permission.
4. Choose **Use these steps and review visit** only if the suggestion matches. You still decide whether to visit and which actions to allow. If a required action or result is unavailable, keep it in your request. A public visit can follow links on the same site only. The AI cannot change that limit.

For a link, compare the suggested stopping point with your words. “Finish with the main heading of that page in view” can become “Stop when its main heading appears”. The heading must identify the linked page. If the exact words matter, include them in your brief and check the full name before allowing a visit. [How the app checks the result](specs/ai-context.md#structured-link-stops).

When the app asks “Where should the journey end?” about a new brief, choose **Edit brief**. The app selects the phrase to clarify. You can say “Stop when the linked page opens” if arriving there is enough.

If the AI asks about a change this computer already understands, compare **Local interpretation** with your words. **Review local change** checks those words again without sending anything. You still decide whether to visit. If the readings disagree or a name is unclear, choose **Edit change**. The app selects the phrase to clarify. Keep any instruction that still matters.

If the app cannot verify a suggestion, choose **Return to your change** or **Return to your steps**. Your wording is still there. **Review change** or **Review new site** lets you continue on this computer. The provider may already have received the first request. Nothing is sent again unless you review and approve a new request.

## Revise a journey on a new site

1. Open the latest version in **Saved journeys**. Choose **Revise journey**. Check the saved steps below the field and describe what to change, such as “Open News instead.” Keep the starting address, other actions and restrictions.
2. Choose **Review change** for local review. You can also [review an AI interpretation](#review-an-ai-interpretation) when available. Restricted article edits use local review only. This first check stays local. Compare the proposed steps with your request. **Decline visit** keeps your wording. Choose **Review change** again when you’re ready. In restricted mode, use **Return without visiting**.
3. If the change looks right, allow a fresh guest visit. The browser needs to reach the changed step again. Check the revised scope before allowing the journey. Restricted mode still requires each action separately. A change to an unrelated control can stop the edit.
4. Review the differences and stopping point. **Approve and save plan** creates the next revision. The original version keeps its results. Each version needs separate permission to run.

If you picked an option under a heading, name the old and new options. You can [change the last dialog button at the same time](specs/guided-discovery.md#revising-a-choice-and-a-dialog-button). You can put the new option first and use [a separate line for the last button](specs/guided-discovery.md#two-replacement-lines).

> Select the radio button “Wide” instead of “Compact”.
>
> Stop by activating Close instead of Proceed.

You can also say “Instead of picking Compact pick Wide, and instead of Proceed as the last step, activate Close.” Check both changes before saving. If the stopping rule names the old option, start a new journey to change that rule.

If the journey follows just one link, try “Choose the Wild birds link instead and keep the same stopping point.” Check the new link name and the exact rule for when to stop. If that rule names the old heading, decide whether you still need that heading before you continue.

On a public site, the new link may be in [another item in the same list](specs/discovered-revisions.md#another-item-in-the-same-list). The browser checks both links. Read the old and new item names and the new address before choosing **Allow this action**. Choose **Stop exploring** if the change looks wrong. If the list changes before the click, the visit can stop. Each saved version looks for its own item when you run it.

On a controlled test site, you can also ask for one value change, such as “Change Topic to Events.” For a search, include the term and the title to open, such as “Search for mugs instead and use the title of Blue mug.” Public sites support same-site links only. Start a separate journey to change the route or restrictions.

## Check a new address

If you only want to check whether one page opens, use **Check just the page**. This separate check cannot follow links or authorize exploration.

1. Enter a public domain or a full HTTPS address in **Starting URL**. Leave out sign-in details, private information and queries. Leave your steps in place.
2. Choose **Review a guest visit**. Check the exact address and what the site will receive. Choose **Return without visiting** to keep editing without contacting the site.
3. **Allow one guest visit** opens just that page. The site may record your request. Your draft, cookies and test accounts stay here. The check uses no AI service. It cannot follow links, fill forms, save a journey or authorize a test.
4. **Stop visit** ends further activity. A request that has already left the computer cannot be recalled. If the result is uncertain, check with the person who set up a11yQuest before trying again.

The check saves a private record on this computer. It can include the address, headings, control names and states, link destinations and keyboard focus. Keep it private even for public pages. The result tells you how many headings and controls the browser found on the page or in an open dialog. If it cannot get a stable view, it says so.

Scripts and extra files are blocked. Some sites need those files or redirect to another page. A missing control or stopped check does not establish a website defect. Use **Return to your draft** to continue. See [guest permissions](specs/guest-permissions.md) for limits and operator checks.

## Request a first-step suggestion

After a guest check, you can ask for help matching the first action in your brief. This is optional. A suggestion alone cannot save a journey.

1. Choose **Review AI request** after the page opens or on your draft for the same address. If you have no steps yet, return to your draft and enter them first.
2. Check who will receive the text, the purpose, model, effort, time and cost limits. Read the instructions and the proposed text, including the heading, control labels and any checked, pressed or expanded states. A label can contain private details or misleading instructions. Expand **Exact request including response format and token limit** to inspect the full message.
3. Choose **Return without sharing** if anything is sensitive or unclear. You can keep editing. **Send once for a suggestion** shares only the reviewed request. **Stop AI request** stops waiting. It cannot recall a message or prevent a charge for one already sent.
4. Check the suggestion or choices against your intent. No action runs. Return to edit your steps or leave them unchanged. If setup or verification fails, your draft remains available. Ask the person who set up a11yQuest to check the [provider settings](specs/provider-requests.md#operator-setup). Keep keys out of the form.

## Review an older prepared journey

The [updated runner](specs/privacy-and-execution.md#prepared-browser-shutdown) prevents a second background request when a prepared journey ends. If **Journey results** says the saved test no longer matches this version of a11yQuest, your original plan and results are still available.

1. Open **Saved journeys**, choose the latest version and select **Revise journey**.
2. Choose **Review plan**. You can leave the steps unchanged. Check the actions, results and stopping point, then choose **Approve and save plan**.
3. To export without visiting the site, choose **View results without running**, then **Review export**. A run still needs its own permission.

Replace any older prepared ZIPs or standalone scripts you or your team use. Copies outside the app cannot update themselves. Public guest journeys keep their existing scripts.

## Share one revision

For a new site, a name such as `journey-revision-2-a1b2c3d4e5.zip` keeps the site and your wording out of the filename. Check the version and short code against the preview. The [reader planning evidence](specs/discovered-revisions.md#local-reader-handoff) stays on the original computer.

For example, `story-pitch-revision-2-a1b2c3d4e5.zip` is the second version of a story pitch. A book journey starts with `book-search`. The short code at the end stays the same when you revise a journey. Use it to distinguish two journeys with the same name and revision number.

1. Match the file in Downloads to the name on the review screen. A browser may add a number in parentheses for a repeated download. Look for the number after `revision-` to find the version. If you're unsure, return to **Saved journeys** and check the steps and ZIP filename again.
2. Share only the reviewed ZIP. Keep the private link, original evidence and credentials to yourself. A teammate can compare the file with **ZIP checksum (SHA-256)** from the preview if needed.
3. The recipient should confirm the source and extract into a fresh folder. On macOS, double-click the ZIP in Finder. On Windows, choose **Extract All** in File Explorer. Open `README.txt` for the route, stopping point and replay instructions. Each visit needs separate permission.
4. If included, `native-reference/README.md` covers VoiceOver and NVDA on prepared desktops. The folder is already extracted. Run `node revisions.js` from inside it to verify the reference files before installation. Its revision numbers and previous results belong to the reference alone.

### ZIP verification

For [#38](https://github.com/coryj627/a11yquest/issues/38), one author first chose a different journey using filenames alone. On a fresh set with a typed response, the author identified the revised story pitch without opening the files. This leaves first-choice recognition uncertain.

The [browser test](../../web/browser.test.mjs) checks the accessible button description, suggested name, response headers, download status and SHA-256 against the preview. With the file list and checksum both closed and both open, the preview fit at widths of 320 and 1,280 CSS pixels. axe-core 4.14.1 reported no violations under the selected A, AA and best-practice checks in those four views.

Two pitch revisions and a book journey extracted with macOS `ditto` and Windows 11 `Expand-Archive`. The checksums and file lists matched all three previews on both systems. Both native reference verifiers succeeded on each platform. No native reader ran. A separate guest ZIP with a clean dependency install refused replay without permission and completed one authorized Playwright visit to a local test page.

## Examples and steps at high zoom

Open **Preview example steps** to read a numbered example while keeping your work. The **Use** buttons replace the URL and steps with the chosen example and move focus to the first step. You can edit either field before review.

The instruction sits directly above the **Steps to follow** text area. A long action may wrap across several visible lines. Press Enter only when you want to start a new action. If a step needs correction, follow the error link to return to your text.

For example, **Open the story pitch form** already includes a check that the form opens. Put the next action, such as changing Topic, on the next line. If a result you need is missing, [keep the line and ask for that check](#when-a-line-describes-a-result).

For [#37](https://github.com/coryj627/a11yquest/issues/37), the [browser checks](../../web/browser.test.mjs) cover entry, preview and correction in a 320 × 200 CSS pixel window. Guidepup Virtual found the instruction, example button and preview. A separate keyboard check at 100%, 200%, 400% and 500% page zoom in Chrome for Testing covered seven states at each zoom level, down to 256 × 162 CSS pixels. The instructions and steps field stayed visible on focus. No page scrolled horizontally. axe-core 4.14.1 reported no violations under the selected A, AA and best-practice checks in these views.

In a repeat of the story pitch task without hints, the author reported saving the original and revision independently after a clarification, an error and an edit. Their initial wording included the form opening as a separate step. The exact zoom level and error were not recorded. This was a repeat participant, so the result cannot establish how a first-time author would interpret the form.

In a separate check at the time, a line describing the dialog appearing prompted the app to suggest Topic choices. The app also needed clarification for an alternative way of naming the Cancel action. The [follow-up](#when-a-line-describes-a-result) addresses both problems.

## When a line describes a result

An **action** is something the visitor does, like activating the story pitch button. A **result** is what happens next, like the form opening. Each action in the plan has a result to check.

If the app asks about “The form loads”, compare that line with the previous action and its expected result.

- **Same result.** If step 1 already checks that the story pitch dialog opens, select **Keep the result of step 1 and remove this repeated line**, then **Apply choice**. Review the removal under **Your clarifications**. The dialog opening stays in **Actions in order**.
- **Another action.** Choose a replacement only if it means what you intended. **Edit brief** returns to the line and selects it for correction.
- **Missing action or result.** Keep your line. Ask the person who set up a11yQuest to add the missing action or check before you continue. For example, if you need to check that focus moves to Topic, a check that the dialog opens cannot confirm that.

If the extra line comes after the last prepared action, use [the correction link](#correct-a-step-after-clarification) to edit it yourself. Check the final result and stopping point before saving.

### Wording and result checks

For [#42](https://github.com/coryj627/a11yquest/issues/42), the [workspace checks](../../web/workspace.test.mjs) compare prepared phrases using Activate, Click and Press with the original Story pitch route. Both button targets, the Topic value, expected results, reader strategy and prohibition stay the same. Negated, combined, conflicting and ambiguous instructions still need clarification. A line identical to the previous result also requires a decision.

The [browser checks](../../web/browser.test.mjs) cover a keyboard revision from Media request to Product question, an unsupported result, correction at the end of a route and preservation of the original version. A repeat decision survived a failed preview and cleared when the preceding action changed. The private note stayed out of the ZIP. Guidepup Virtual found the previous action and result, the repeat choice and both book journey checks in review.

A separate Chrome keyboard check at 100%, 200%, 400% and 500% zoom covered the question, unanswered choice, selected choice, end-of-route error and final review. No page scrolled horizontally. axe-core 4.14.1 reported no violations under the selected A, AA and best-practice rules in these 20 views.

In Chrome, one author reported saving the Story pitch revision with VoiceOver and the keyboard alone. The only reported difficulty was the instruction to ask an “operator” for help. The revised guidance explains when to edit wording and when to keep the line and ask the person who set up a11yQuest to add a missing action or check. The session used a fresh workspace with site visits and observation logging disabled. Guidepup Virtual found the revised guidance during clarification and at the end of a route.

## Correct a step after clarification

An action is something the visitor does, such as following the title link for **A Year in Provence**. Opening the book details is the expected result of that action. The plan already checks for the book heading.

If you accept a suggestion and a later step goes beyond the prepared route, the editor keeps your change. The error names the first unsupported step and explains where the route ends.

1. Follow the **Go to step** link to select the line in **Steps to follow**.
2. If it only repeats the expected result, delete the selected line. If it describes a missing action or check, keep it and ask the person who set up a11yQuest to add it before you continue.
3. Choose **Review plan** after editing. Check your clarifications, the actions and the stopping point before saving. You can return to the saved version without changing it. No site opens during correction.

For [#39](https://github.com/coryj627/a11yquest/issues/39), the [browser checks](../../web/browser.test.mjs) cover new journeys and revisions, keyboard focus and selection, retained corrections, the original version and the final two-action plan. A separate test interrupts the preview and checks that a later edit supersedes the earlier choice. Guidepup Virtual checks whether the error, expected result and link can be found.

In a VoiceOver and Chrome retest, the author reported that the error made it clear the route ended at step 2 and saved the revision with VoiceOver and the keyboard alone. The author used a fresh workspace with visits and observation logging disabled. The automated checks verified focus and line selection separately.

## Scope

The host matches whole instructions to screened observations for prepared sites. Prepared journeys and replay require no model. [New public sites](#explore-a-new-site) support simple link instructions and [optional suggestions](#request-a-first-step-suggestion). AI requests use [Sonnet 5.5 at medium effort](specs/provider-requests.md#limits-and-private-records). The interface accepts text only. An operator can add observed actions and a designated account using the [setup specification](specs/web-authoring.md). Unsupported instructions need clarification. Don't replace a required action with a different one just to finish.

| Prepared task | Browser and reader availability |
|---|---|
| Story pitch | Open the dialog, change Topic to Media request, Product question or Sponsorship, then use Cancel. The complete route has a virtual strategy. Media request and Product question include the matching [verified native reference](ilts-04-export.md) in the `native-reference` folder. |
| Book search | Open Travel, then follow the text title for A Year in Provence. Browser and virtual execution are available. No native artifact is available. |
| Additional prepared sites | Playwright uses the supplied controls and observations. The reference reader scripts cannot be assigned to unrelated tasks. |

Authors can stop after an earlier prepared action by ending the brief there. A partial pitch route has no matching reader strategy. VoiceOver and NVDA require separate prepared desktops. Results from prior pilots are never counted as attempts here.

## Operator setup

Use Node.js 24.19 or later and npm. Check `tar --version` on the host. System bsdtar on macOS and Windows 11 writes ZIP directly. **GNU tar hosts also require Info-ZIP**. Check that `zip -v` works in the shell that starts the app. If an export reports a missing tool, install it and review the export again. The saved revision remains available. The tests use `unzip` outside Windows.

From the checkout root run the following once. Installation needs package and browser access unless these are already cached.

```sh
npm ci --prefix references/ilts-04 --ignore-scripts
cd references/ilts-04
npx playwright install --only-shell chromium
cd ../..
```

Start the local host with `node web/server.mjs`. Open the printed link on this computer. Treat it like a password. Keep the process running during a session. Stop it with Control+C after pending visits finish. A restart issues a new link. The default private history is `~/.a11yquest`. Set `A11YQUEST_HOME` to a separate private directory per author or study session. Keep this folder outside the checkout and shared storage. A POSIX directory must be accessible only to its owner. Use one host per folder.

## Verification and limits

Run the following from the root after setup. The tests use local fixtures and the pinned browser.

```sh
node --test web/*.test.mjs references/author-study/*.test.mjs references/interview/*.test.mjs references/playwright/*.test.mjs references/evaluation/*.test.mjs references/ilts-04/*.test.js references/ilts-04/export/*.test.js
```

- The keyboard test at 320 CSS pixels with forced colors covers validation, clarification, separate approval, a real loopback visit, revision, download, saved history, Help and focus return. Guidepup Virtual discovered the authoring heading, fields and review button. The tests caught a duplicate icon/dialog ID and loss of focus on closing history. Both were corrected.
- A separate axe-core 4.14.1 check flagged error association and heading order. After correction, the tested initial desktop and phone views, help, error, history, reviews, permissions, results and export previews had no reported violations under the selected A, AA and best-practice rules. Automated checks cannot establish independent usability. [Issue #17](https://github.com/coryj627/a11yquest/issues/17) covers the [participant study](independent-authoring.md).
- The first live Playwright visits completed both examples. Guidepup Virtual completed the catalog. The first pitch reader visit lost its record. A separate diagnostic reproduced an unfinished image request during shutdown. The corrected runner closes pages and drains intercepted requests before disposing of the context.
- On fresh verification both Playwright journeys completed again. Guidepup Virtual completed the catalog in 20 commands. The pitch reader used 20 commands and confirmed only opening the dialog. It reached the option but could not verify the changed selection. Cancel remained unreached. No site defect is inferred. No native reader was run.
- A synthetic account test checked that review made no request, one permission produced one sign-in and a visit, and no credential value or binding path entered the export. A separate extracted guest archive matched its preview and ran a one-step local journey with a fresh dependency install. The first offline install lacked a cached package. Fetching locked dependencies resolved it.

## Generated journey IDs

[Issue #34](https://github.com/coryj627/a11yquest/issues/34) arose during preparation for [#17](https://github.com/coryj627/a11yquest/issues/17). An export failed once and succeeded on retry. A deterministic reproduction showed that a fresh ID with thirteen consecutive digits could trigger the sensitive-number check at preview or export revalidation. The failing random value from the first run was not captured.

New IDs separate the two halves with a letter. Existing IDs remain readable. The [regression test](../../web/workspace.test.mjs) forces all-decimal random output through preview, save, restart and export, reopens an older record and checks that the same digits in an author brief are still withheld.
