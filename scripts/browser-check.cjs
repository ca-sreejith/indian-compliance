const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const { chromium } = require("playwright-core");
const { AxeBuilder } = require("@axe-core/playwright");
(async () => {
  const port = process.env.BROWSER_TEST_PORT ?? "3418";
  const base = "http://127.0.0.1:" + port + "/indian-compliance/";
  const server = spawn(process.execPath, ["scripts/dev.js"], {
    env: { ...process.env, PORT: port },
    stdio: ["ignore", "pipe", "inherit"],
  });
  let browser;
  try {
    await Promise.race([
      once(server.stdout, "data"),
      once(server, "exit").then(([code]) => {
        throw new Error("Test server exited with code " + code);
      }),
    ]);
    browser = await chromium.launch({
      executablePath: process.env.BROWSER_EXECUTABLE,
    });
    const feed = require("../site/data/feed.json");
    const {deadlineNotice}=await import("../site/engine.js");
    const notices=feed.items.filter(deadlineNotice);
    const notificationCount=notices.filter(item=>item.type==="Notification").length;
    const errors = [];
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
      [320, 700],
    ]) {
      const context = await browser.newContext({
        viewport: { width, height },
        colorScheme: width === 390 ? "dark" : "light",
      });
      const page = await context.newPage();
      page.on("pageerror", (error) => errors.push(error.message));
      await page.clock.setFixedTime(new Date("2026-12-05T05:30:00Z"));
      await page.goto(base);
      await page
        .getByRole("heading", { name: "Compliance dashboard" })
        .waitFor();
      assert.match(
        await page.locator(".window-label").innerText(),
        /Sat,? 5 Dec,? 2026 – Mon,? 4 Jan,? 2027/,
      );
      assert.equal(
        await page.locator("#upcoming-cards .home-flip").filter({hasText:"Report sales under GST (GSTR-1)"}).count(),
        1,
      );
      assert.equal(await page.locator(".dashboard-summary").count(),0);
      assert.equal(await page.getByText("Coverage is still expanding.",{exact:false}).count(),0);
      assert.equal(await page.locator(".overview-band").count(),0);
      assert.equal(await page.getByText("Source-linked records",{exact:false}).count(),0);
      assert.equal(await page.getByRole("navigation",{name:"Main navigation"}).getByRole("link",{name:"About",exact:true}).count(),1);
      const assertCount=async()=>{const cards=await page.locator("#upcoming-cards .home-flip").count();assert.match(await page.locator("#deadline-summary > strong").innerText(),new RegExp("^"+cards+" upcoming deadline"));return cards;};
      const thirty=await assertCount();
      assert.ok(await page.locator("#upcoming-cards .home-flip").first().evaluate(el=>el.getBoundingClientRect().top<innerHeight),"First deadline card should be above fold");
      await page.getByRole("button",{name:"List",exact:true}).click();
      assert.equal(await page.locator(".date-list-row").count(),thirty);
      const dateGroups=await page.locator(".date-group").evaluateAll(el=>el.map(n=>n.id));
      assert.deepEqual(dateGroups,[...dateGroups].sort());
      await page.getByRole("button",{name:"Calendar",exact:true}).click();
      assert.equal(await page.locator(".date-list-row").count(),thirty);
      const calendarDays=page.locator("[data-calendar-date]");
      assert.ok(await calendarDays.count()>0);
      assert.equal(await calendarDays.evaluateAll(el=>el.reduce((sum,x)=>sum+Number(x.querySelector("small").textContent),0)),thirty);
      await calendarDays.first().click();
      assert.match(await page.evaluate(()=>document.activeElement.id),/^due-/);
      for(const view of ["Calendar","List"]){
        await page.getByRole("button",{name:view,exact:true}).click();
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
        const report=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21aa"]).analyze();
        assert.deepEqual(report.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),[],view+" at "+width);
      }
      await page.getByRole("button",{name:"Cards",exact:true}).click();
      await assertCount();
      await page.getByRole("button",{name:"7 days",exact:true}).click();const seven=await assertCount();assert.ok(seven<=thirty);
      await page.getByRole("button",{name:"90 days",exact:true}).click();assert.ok(await assertCount()>=thirty);
      if(width===1440){
        await page.getByRole("button",{name:"List",exact:true}).click();
        const occurrences=page.locator(".date-list-row").filter({hasText:"Report sales under GST (GSTR-1)"});
        assert.ok(await occurrences.count()>=2);
        const period=await occurrences.nth(1).locator("p").innerText();
        const href=await occurrences.nth(1).getByRole("link").getAttribute("href");
        await occurrences.nth(1).getByRole("link").click();
        assert.ok((await page.locator(".exact-record .detail-date").innerText()).includes(period.split(" · ").at(-1)));
        assert.equal(await page.locator(".exact-record button[data-track]").count(),1);
        await page.reload();await page.locator(".exact-record").waitFor();
        assert.ok((await page.locator(".exact-record .detail-date").innerText()).includes(period.split(" · ").at(-1)));
        await page.locator(".exact-record button[data-track]").click();
        await page.getByRole("navigation").getByRole("link",{name:"My deadlines"}).click();
        assert.ok((await page.locator(".track-row").innerText()).includes(period.split(" · ").at(-1)));
        await page.getByRole("button",{name:"Remove",exact:true}).click();
        await page.getByRole("navigation").getByRole("link",{name:"Dashboard"}).click();
        await page.getByRole("button",{name:"90 days",exact:true}).click();
      }
      await page.locator("#home-class").selectOption("common");
      assert.ok((await page.locator(".home-flip").evaluateAll(el=>el.map(e=>e.dataset.classification))).every(x=>x==="common"));
      await page.locator("#home-class").selectOption("all");
      await page.getByRole("button",{name:"GST",exact:true}).click();await assertCount();assert.ok((await page.locator(".home-flip .home-flip-front .law-pill").allTextContents()).every(t=>t==="GST"));
      await page.getByRole("button",{name:"All categories",exact:true}).click();
      await page.getByRole("button",{name:"30 days",exact:true}).click();
      await page.getByText("How is this counted?",{exact:true}).click();await page.getByText("Each scheduled filing period and scope",{exact:false}).waitFor();
      await page.getByText("How is this counted?",{exact:true}).click();
      assert.ok(await page.locator("#upcoming-cards .home-flip").count()>=1);
      assert.equal(await page.locator(".week-day").count(),8);
      const gstCard=page.locator("#upcoming-cards .home-flip").filter({hasText:"Report sales under GST (GSTR-1)"});
      assert.equal(await gstCard.locator(".category-dot").innerText(),"GST");
      assert.equal(await gstCard.locator(".due-pill").innerText(),"6 days left");
      if(width===1440){await gstCard.hover();assert.equal(await gstCard.getAttribute("data-flipped"),"true");await page.mouse.move(1,1);assert.equal(await gstCard.getAttribute("data-flipped"),"false");}
      await page.mouse.move(1,1);await gstCard.focus();await page.keyboard.press("Escape");await page.keyboard.press("Enter");
      assert.equal(await gstCard.getAttribute("data-flipped"),"true");
      await gstCard.focus();await page.keyboard.press("Space");
      assert.equal(await gstCard.getAttribute("data-flipped"),"false");
      await gstCard.getByRole("button",{name:"Track deadline"}).click();
      await page.getByRole("navigation").getByRole("link",{name:"My deadlines"}).click();
      await page.locator(".track-row").waitFor();
      assert.equal(await page.locator(".track-row").count(),1);
      await page.getByText("Export upcoming tracked dates to calendar",{exact:true}).click();
      await page.getByLabel("Reminder before deadline").selectOption("7");
      const calendarDownload=page.waitForEvent("download");
      await page.getByRole("button",{name:"Download calendar (.ics)"}).click();
      assert.match((await calendarDownload).suggestedFilename(),/\.ics$/);
      await page.locator("[data-track-status]").selectOption("completed");
      assert.equal(await page.locator("[data-track-status]").inputValue(),"completed");
      await page.reload();
      await page.locator(".track-row").waitFor();
      assert.equal(await page.locator("[data-track-status]").inputValue(),"completed");
      await page.getByRole("button",{name:"Remove",exact:true}).click();
      await page.getByRole("navigation").getByRole("link",{name:"Dashboard"}).click();
      await page.reload();
      await page.getByRole("heading", {name:"Compliance dashboard"}).waitFor();
      await page.keyboard.press("Tab");
      assert.equal(
        await page.evaluate(() => document.activeElement.textContent),
        "Skip to content",
      );
      await page.keyboard.press("Enter");
      assert.equal(
        await page.evaluate(() => document.activeElement.id),
        "main",
      );
      for (const [route, title] of [
        ["home", "Compliance dashboard"],
        ["compliances", "Compliance directory"],
        ["events", "Event-based deadlines"],
        ["updates", "Deadline updates"],
        ["about", "About"],
        ["discover", "Find my compliances"],
        ["tracker", "My deadlines"],
      ]) {
        await page.evaluate((hash) => (location.hash = hash), route);
        await page.getByRole("heading", { name: title, level: 1 }).waitFor();
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
          route + " overflows at " + width,
        );
        const report = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
          .analyze();
        assert.deepEqual(
          report.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
          [],
          route + " at " + width,
        );
      }
      if (width === 1440) {
        await page.getByRole("navigation").getByRole("link",{name:"Dashboard"}).click();
        await page.getByRole("link",{name:/Professional directory/}).click();
        await page.getByRole("table").waitFor();
        await page.getByRole("navigation").getByRole("link",{name:"Dashboard"}).click();
        await page.getByLabel("Find a compliance").fill("ITR");
        await page.getByRole("button",{name:"Search",exact:true}).click();
        await page.locator("#rule-it-return-other").waitFor();
        await page.getByRole("navigation").getByRole("link",{name:"Directory"}).click();
        await page.getByLabel("Search obligations").fill("ITR");
        await page.getByRole("checkbox",{name:"Compact professional view"}).check();
        await page.getByRole("table").waitFor();
        const csv=page.waitForEvent("download");
        await page.getByRole("button",{name:"Export CSV"}).click();
        assert.match((await csv).suggestedFilename(),/\.csv$/);
        await page.getByRole("button",{name:"Reset",exact:true}).click();
        await page.evaluate(()=>location.hash="#discover");
        await page.getByRole("radio",{name:"Salaried employee"}).check();
        await page.getByLabel("How do you operate?").selectOption("Individual");
        await page.getByLabel("Where are you based?").selectOption("Kerala");
        await page.getByRole("button",{name:"Continue",exact:true}).click();
        await page.getByRole("heading",{name:"Tell us a little more"}).waitFor();
        await page.getByRole("button",{name:"Back",exact:true}).click();
        assert.equal(await page.getByLabel("Where are you based?").inputValue(),"Kerala");
        await page.getByRole("button",{name:"Continue",exact:true}).click();
        assert.equal(await page.getByLabel("GST filing arrangement").isVisible(),false);
        await page.getByLabel("Do you have a GST registration?").selectOption("no");
        await page.getByText("More tax details (if you know them)",{exact:true}).click();
        await page.getByLabel("Income return category (if known)").selectOption("other");
        await page.getByLabel("Do you know whether you need to file an income tax return?").selectOption("yes");
        await page.getByRole("button",{name:"Find possible obligations"}).click();
        await page.locator("#discover-results > .directory-entry #rule-it-return-other").waitFor();
        assert.equal(await page.locator("#discover-results #rule-mca-first-auditor").count(),0);
        await page.reload();await page.getByRole("heading",{name:"Your compliance checklist"}).waitFor();
        await page.getByRole("button",{name:"Edit answers"}).click();
        assert.equal(await page.getByRole("radio",{name:"Salaried employee"}).isChecked(),true);
        assert.equal(await page.getByLabel("How do you operate?").inputValue(),"Individual");
        await page.getByRole("button",{name:"Clear profile"}).click();
        assert.equal(await page.getByLabel("How do you operate?").inputValue(),"");
        assert.equal(await page.evaluate(()=>localStorage.getItem("ice:profile")),"{}");
        await page
          .getByRole("link", { name: "Directory", exact: true })
          .click();
        await page.getByRole("button",{name:"Filters",exact:true}).click();
        await page.getByText("Industry",{exact:true}).click();
        await page.getByLabel("Find industry").fill("manufacturing");
        await page
          .getByRole("checkbox", { name: "Food manufacturing", exact: true })
          .check();
        const fssaiRecord = page.locator("#results #rule-fssai-d1");
        assert.equal(await fssaiRecord.count(), 1);
        assert.ok(await page.locator("#directory-chips button").count()>=1);
        await fssaiRecord.locator("summary").first().click();
        await fssaiRecord.getByText("Checked on",{exact:false}).waitFor();
        assert.equal(await fssaiRecord.getByText("Engine coverage starts").count(),0);
        const order=await page.locator(".directory-row .directory-main small:last-child").allTextContents();
        assert.ok(order.length>0);
        await page.evaluate(()=>location.hash="#events");
        await page.getByLabel("Event",{exact:true}).selectOption("Director appointment or designation change");
        await page.getByLabel("Actual date").fill("2026-11-05");
        await page.getByLabel("Entity").selectOption("Company");
        await page.getByRole("button",{name:"Calculate deadlines"}).click();
        await page.getByText("Potential · more facts needed").first().waitFor();
        await page.getByLabel("Is this an IFSC company?").selectOption("true");
        await page.getByLabel("Reportable DIR-12 appointment or designation change?").selectOption("true");
        await page.getByRole("button",{name:"Calculate deadlines"}).click();
        assert.match(await page.locator("#event-results").innerText(),/4 Jan,? 2027/);
        await page.getByLabel("Event",{exact:true}).selectOption("Company registration");
        await page.getByLabel("Actual date").fill("2026-11-05");
        await page.getByLabel("Entity").selectOption("Company");
        await page.getByRole("button", { name: "Calculate deadlines" }).click();
        await page.getByText("Potential · more facts needed").waitFor();
        await page
          .getByLabel("Government owned or controlled?")
          .selectOption("false");
        await page.getByRole("button", { name: "Calculate deadlines" }).click();
        await page
          .getByRole("button", { name: "Save event on this device" })
          .click();
        await page.getByRole("link", { name: "Dashboard", exact: true }).click();
        assert.equal(
          await page.locator(".row").getByText("Due today", { exact: true }).count(),
          2,
        );
        await page.evaluate(()=>location.hash="#events");
        await page.getByRole("button", { name: "Edit", exact: true }).click();
        await page.getByLabel("Actual date").fill("2026-11-06");
        await page.getByRole("button", { name: "Calculate deadlines" }).click();
        await page.getByRole("button", { name: "Save changes" }).click();
        await page.getByRole("button", { name: "Delete", exact: true }).click();
        await page.getByText("Event deleted.").waitFor();
        await page.getByRole("link", { name: "Updates", exact: true }).click();
        await page.getByText("Automatic CBDT monitoring is paused.", {exact:false}).waitFor();
        await page.getByText("Official source availability", {exact:true}).click();
        assert.equal(await page.locator("details.rule").getByText("Paused",{exact:true}).count(),3);
        if(notificationCount)await page.getByLabel("Document type").selectOption("Notification");
        await page
          .getByRole("status")
          .getByText(
            Math.min(24, notificationCount||notices.length) +
              " of " +
              (notificationCount||notices.length) +
              " notices",
          )
          .waitFor();
        await page.getByRole("button", { name: "Toggle colour theme" }).click();
        assert.equal(
          await page.locator("html").getAttribute("data-theme"),
          "dark",
        );
      }
      await page.close();
      console.log(
        "PASS " +
          width +
          " × " +
          height +
          ": seven screens, tracker persistence, overflow, WCAG axe checks" +
          (width === 1440
            ? ", end-to-end navigation and event persistence"
            : ""),
      );
    }
    const specialContext=await browser.newContext({viewport:{width:390,height:844},reducedMotion:"reduce",hasTouch:true,isMobile:true});
    const specialPage=await specialContext.newPage();
    specialPage.on("pageerror",error=>errors.push(error.message));
    await specialPage.clock.setFixedTime(new Date("2027-05-25T05:30:00Z"));
    await specialPage.goto(base);
    const cards=specialPage.locator('#upcoming-cards .home-flip:not([data-classification="common"])');
    await cards.first().waitFor();
    assert.ok(await cards.count()>=2);
    const first=cards.first();
    await first.locator(".home-flip-front").tap();
    assert.equal(await first.getAttribute("data-flipped"),"true");
    const downloadPromise=specialPage.waitForEvent("download");
    await first.getByRole("button",{name:"Add reminder"}).click();
    const download=await downloadPromise;assert.match(download.suggestedFilename(),/\.ics$/);
    assert.equal(await first.getAttribute("data-flipped"),"true");
    await first.getByRole("button",{name:"Flip back"}).click();
    assert.equal(await first.getAttribute("data-flipped"),"false");
    assert.equal(await specialPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await specialContext.close();
    console.log("PASS Home flip cards, calendar reminder download and mobile interaction");
    assert.deepEqual(errors, []);
  } finally {
    server.kill();
    await browser?.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
