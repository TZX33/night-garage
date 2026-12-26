import {expect, openCatalog, origin, test} from "./site-fixture.mjs";

// First-time newbie interactive walkthrough suite (mobile 390x844 + desktop)
test.describe("小白首次访问全流程真实交互走查", () => {
  test("1. 手机单行顶栏（≤58px）、下滑分层、右下角回顶不清空筛选且不挡对比托盘", async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await openCatalog(page, "/");

    // Single-row compact sticky header check
    const headerBox = await page.locator("#site-top").boundingBox();
    expect(headerBox.height).toBeLessThanOrEqual(58);
    const navLinks = page.locator(".nav a");
    await expect(navLinks).toHaveCount(3);
    const ys = await navLinks.evaluateAll(nodes => nodes.map(n => Math.round(n.getBoundingClientRect().top)));
    expect(new Set(ys).size).toBe(1); // All 3 nav items strictly on 1 single row

    // Select 3 cars so bottom compare dock appears (narrow screen may wrap pills)
    const rows = page.locator(".catalog-row");
    for (let i = 0; i < 3; i++) {
      await rows.nth(i).getByRole("button", {name: /^加入对比/}).click();
    }
    await expect(page).toHaveURL(origin + "/"); // Clicking compare never navigates
    await expect(page.locator("#compare-dock")).toBeVisible();

    // Filter to a category & expand more, then scroll down
    await page.getByRole("button", {name: "超跑 / 跑车", exact: true}).click();
    await page.getByRole("button", {name: "显示更多", exact: true}).click();
    await expect(page.locator(".catalog-row")).toHaveCount(40);
    await page.evaluate(() => window.scrollTo(0, 1400));
    await page.waitForTimeout(120);

    // Header gains scrolled visual elevation; back-to-top appears above compare dock with zero overlap
    await expect(page.locator("body")).toHaveClass(/is-scrolled/);
    const btt = page.locator("#back-to-top");
    await expect(btt).toBeVisible();
    const bttBox = await btt.boundingBox();
    const dockBox = await page.locator("#compare-dock").boundingBox();
    expect(bttBox.y + bttBox.height).toBeLessThanOrEqual(dockBox.y - 4);

    // Click back-to-top -> returns to top, preserves category filter & 40 loaded rows
    await btt.click();
    await page.waitForFunction(() => window.scrollY < 30);
    await expect(page.getByRole("button", {name: "超跑 / 跑车", exact: true})).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".catalog-row")).toHaveCount(40);
  });

  test("2. 查车与枪械道具：整卡点击（图片/文字/表格）直接进详情，弹窗无新标签原图按钮", async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});

    for (const [path, detailPrefix] of [["/", "/vehicles/"], ["/weapons/", "/weapons/"]]) {
      await openCatalog(page, path);

      // Gallery mode: clicking card image opens detail page directly
      const firstRow = page.locator(".catalog-row").first();
      const expectedSlug = await firstRow.getAttribute("data-card-slug");
      await firstRow.locator(".card-art").click();
      await expect(page).toHaveURL(origin + detailPrefix + expectedSlug + "/");

      // Detail main photo opens in-page zoom WITHOUT "在新标签页打开原图"
      if (await page.locator(".picture-link").count()) {
        await page.locator(".picture-link").click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await expect(page.getByRole("link", {name: "在新标签页打开原图"})).toHaveCount(0);
        await page.getByRole("button", {name: "关闭", exact: true}).click();
      }

      // Return via smart-back -> switch to table layout -> click metadata area -> opens detail
      await page.locator('[data-action="smart-back"]').click();
      await expect(page).toHaveURL(origin + path);
      await page.getByRole("button", {name: "参数表", exact: true}).click();
      const secondRow = page.locator(".catalog-row").nth(1);
      const secondSlug = await secondRow.getAttribute("data-card-slug");
      await secondRow.locator(".catalog-meta").click();
      await expect(page).toHaveURL(origin + detailPrefix + secondSlug + "/");
    }
  });

  test("3. 深处浏览进详情：左上角返回与浏览器后退均精准恢复位置、条数与视图，直开外链不误退", async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    await openCatalog(page, "/");

    // Expand to 40 items, switch to table view, scroll deep
    await page.getByRole("button", {name: "参数表", exact: true}).click();
    await page.getByRole("button", {name: "显示更多", exact: true}).click();
    await expect(page.locator(".catalog-row")).toHaveCount(40);

    const targetRow = page.locator(".catalog-row").nth(24);
    await targetRow.scrollIntoViewIfNeeded();
    await page.waitForTimeout(80);
    const beforeScroll = await page.evaluate(() => window.scrollY);
    expect(beforeScroll).toBeGreaterThan(800);

    // Enter detail via clicking card image
    await targetRow.locator(".card-art").click();
    await expect(page).toHaveURL(/\/vehicles\/.+\/$/);
    const backBtn = page.locator('[data-action="smart-back"]');
    await expect(backBtn).toHaveText("← 返回查车");

    // Click top-left back -> restores scroll position, 40 rows, and table view
    await backBtn.click();
    await expect(page).toHaveURL(origin + "/");
    await expect(page.locator(".catalog-row")).toHaveCount(40);
    await expect(page.locator("#catalog-list")).toHaveClass(/catalog-table/);
    await page.waitForTimeout(100);
    const afterSmartBack = await page.evaluate(() => window.scrollY);
    expect(Math.abs(afterSmartBack - beforeScroll)).toBeLessThan(36);

    // Re-enter and test browser back (same as iOS edge-swipe)
    await page.locator(".catalog-row").nth(24).locator(".card-art").click();
    await expect(page).toHaveURL(/\/vehicles\/.+\/$/);
    await page.goBack();
    await expect(page).toHaveURL(origin + "/");
    await page.waitForTimeout(100);
    const afterGoBack = await page.evaluate(() => window.scrollY);
    expect(Math.abs(afterGoBack - beforeScroll)).toBeLessThan(36);

    // Direct entry from external link -> shows fallback label "← 浏览查车" and navigates safely
    await page.goto(origin + "/vehicles/grotti-cheetah-95/");
    await expect(page.locator('[data-action="smart-back"]')).toHaveText("← 浏览查车");
    await page.locator('[data-action="smart-back"]').click();
    await expect(page).toHaveURL(origin + "/");

    // In-page anchors (#appearances + trim) followed by smart-back STILL returns to catalog (Codex P1 #1)
    await page.locator("#catalog-search").fill("炎魔");
    await page.locator('a.model-title[href="/vehicles/canis-mesa/"]').click();
    await expect(page).toHaveURL(origin + "/vehicles/canis-mesa/");
    await page.getByRole("link", {name: "6 套原厂外观"}).click();
    await page.getByRole("link", {name: "炎魔践踏者 3", exact: true}).click();
    await expect(page.locator(".appearance:target")).toContainText("$975");
    await page.locator('[data-action="smart-back"]').click();
    await expect(page).toHaveURL(origin + "/");
    await expect(page.locator("#catalog-search")).toHaveValue("炎魔");
  });

  test("5. Codex 验收补测：360px 保留夜航、中文厂牌/英文片名检索、含同系列完整筛选、对照模式返回恢复", async ({page}) => {
    // 360px single-row header keeps "夜航" visible without horizontal overflow
    await page.setViewportSize({width: 360, height: 800});
    await openCatalog(page, "/");
    await expect(page.locator(".brand-short")).toBeVisible();
    const widths = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    expect(widths[0]).toBeLessThanOrEqual(widths[1]);

    // Brand Chinese alias from placeholder ("保时捷" -> Pfister)
    await page.goto(origin + "/culture/brands/");
    await page.locator("#brand-search").fill("保时捷");
    await expect(page.locator('#brand-wall .brand-tile[data-brand-slug="pfister"]')).toBeVisible();

    // Movie English alias ("Miami Vice") + "含同系列" includes multi-level movies ("头文字D", "速度与激情")
    await page.goto(origin + "/culture/movies/");
    await page.locator("#movie-search").fill("Miami Vice");
    await expect(page.locator('#movie-grid .movie-card[data-movie-slug="miami-vice"]')).toBeVisible();
    await page.locator("#movie-search").clear();
    await page.locator('[data-action="movie-filter"][data-id="同系列"]').click();
    await expect(page.locator('#movie-grid .movie-card[data-movie-slug="initial-d"]')).toBeVisible();
    await expect(page.locator('#movie-grid .movie-card[data-movie-slug="fast-and-furious"]')).toBeVisible();
    await expect(page.locator('#movie-grid .movie-card[data-movie-slug="john-wick"]')).toBeVisible();

    // Compare mode + split restored when returning from item detail
    await page.goto(origin + "/culture/compare/");
    await page.locator('[data-action="slider-pick"][data-id="karin-futo-85"]').click();
    const futoStage = page.locator('[data-slider-panel="karin-futo-85"] [data-ba-slider]');
    await futoStage.locator('[data-action="ba-layout"][data-mode="slider"]').click();
    await futoStage.locator('[data-action="ba-preset"][data-val="100"]').click();
    await futoStage.getByRole("link", {name: "查看完整词条 →"}).click();
    await expect(page).toHaveURL(origin + "/vehicles/karin-futo-85/");
    await page.locator('[data-action="smart-back"]').click();
    await expect(page).toHaveURL(origin + "/culture/compare/");
    const restoredStage = page.locator('[data-slider-panel="karin-futo-85"] [data-ba-slider]');
    await expect(restoredStage).toHaveAttribute("data-compare-mode", "slider");
    expect(await restoredStage.evaluate(node => node.style.getPropertyValue("--split"))).toBe("100%");
  });

  test("4. 夜航文化志四栏完整动线：专题故事、游戏与现实、厂牌彩蛋、影视名场面互不跳出文化志", async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});

    // Legacy hash redirect works cleanly
    await page.goto(origin + "/culture/#zone-compare");
    await expect(page).toHaveURL(origin + "/culture/compare/");

    // Culture Hub -> 4 equal cards with 4 distinct cover images
    await page.goto(origin + "/culture/");
    await expect(page.locator(".hub-card")).toHaveCount(4);
    const hubSrcs = await page.locator(".hub-card img").evaluateAll(imgs => imgs.map(i => i.getAttribute("src")));
    expect(new Set(hubSrcs).size).toBe(4);

    // 4a. Themes: 4 story cards -> story page -> item detail -> smart back returns to story page & keeps Culture nav active
    await page.locator('.hub-card[href="/culture/themes/"]').click();
    await expect(page).toHaveURL(origin + "/culture/themes/");
    await expect(page.locator(".theme-story-card")).toHaveCount(4);
    await page.locator('.theme-story-card[href="/culture/themes/neon-miami/"]').click();
    await expect(page).toHaveURL(origin + "/culture/themes/neon-miami/");
    await page.locator(".exhibit-card").first().locator(".exhibit-art").click();
    await expect(page).toHaveURL(/\/vehicles\/.+\/$/);
    await expect(page.locator('[data-action="smart-back"]')).toHaveText("← 返回专题：霓虹迈阿密");
    await expect(page.locator('.nav a[href="/culture/"]')).toHaveAttribute("aria-current", "page");
    await page.locator('[data-action="smart-back"]').click();
    await expect(page).toHaveURL(origin + "/culture/themes/neon-miami/");

    // 4b. Game & Reality: first pair is matched-angle slider with drag hint; mismatched pair defaults to side-by-side
    await page.goto(origin + "/culture/compare/");
    const stage = page.locator(".slider-panel:not([hidden]) [data-ba-slider]");
    await expect(stage).toHaveAttribute("data-compare-mode", "slider");
    await expect(stage.locator(".ba-drag-hint")).toBeVisible();
    await stage.locator('[data-action="ba-preset"][data-val="100"]').click();
    await expect(stage).toHaveClass(/has-interacted/);
    // Step to next pair & pick opposite-angle pair (karin-futo-85)
    await page.locator('[data-action="slider-step"][data-dir="1"]').click();
    await expect(page.locator("#compare-counter")).toHaveText(/^2 \/ /);
    await page.locator('[data-action="slider-pick"][data-id="karin-futo-85"]').click();
    const futoStage = page.locator('[data-slider-panel="karin-futo-85"] [data-ba-slider]');
    await expect(futoStage).toHaveAttribute("data-compare-mode", "side");
    await expect(futoStage.locator(".ba-side-grid")).toBeVisible();
    const sideHeights = await futoStage.locator(".ba-side-card img").evaluateAll(imgs => imgs.map(i => i.getBoundingClientRect().height));
    expect(sideHeights.every(h => h > 100 && h < 300)).toBe(true);

    // 4c. Brands: search visible above fold, punchline/count visible on mobile, paginated + stays inside Culture
    await page.goto(origin + "/culture/brands/");
    const brandSearchBox = await page.locator("#brand-search").boundingBox();
    expect(brandSearchBox.y).toBeLessThan(600);
    await expect(page.locator("#brand-wall .brand-tile:not([hidden])")).toHaveCount(18);
    await expect(page.locator("#brand-wall .brand-tile:not([hidden]) .brand-sub").first()).toBeVisible();
    await page.locator('[data-action="brand-more"]').click();
    await expect(page.locator("#brand-wall .brand-tile:not([hidden])")).toHaveCount(36);
    await page.locator("#brand-search").fill("Porsche");
    await page.locator('#brand-wall .brand-tile[data-brand-slug="pfister"]').click();
    await expect(page).toHaveURL(origin + "/culture/brands/pfister/");
    await page.locator(".exhibit-card").first().locator(".exhibit-art").click();
    await expect(page).toHaveURL(/\/vehicles\/.+\/$/);
    await expect(page.locator('[data-action="smart-back"]')).toHaveText("← 返回厂牌：Pfister");
    await page.locator('[data-action="smart-back"]').click();
    await expect(page).toHaveURL(origin + "/culture/brands/pfister/");

    // 4d. Movies: deduplicated search (using alias "john wick") -> movie page -> weapon detail -> returns to movie page
    await page.goto(origin + "/culture/movies/");
    await page.locator("#movie-search").fill("john wick");
    await expect(page.locator("#movie-grid .movie-card:not([hidden])")).toHaveCount(1);
    await page.locator('#movie-grid .movie-card[data-movie-slug="john-wick"]').click();
    await expect(page).toHaveURL(origin + "/culture/movies/john-wick/");
    await page.locator('.exhibit-card[data-card-slug="klose-k17"] .exhibit-art').click();
    await expect(page).toHaveURL(origin + "/weapons/klose-k17/");
    await expect(page.locator('[data-action="smart-back"]')).toHaveText("← 返回《疾速追杀》");
    await page.locator('[data-action="smart-back"]').click();
    await expect(page).toHaveURL(origin + "/culture/movies/john-wick/");
  });
});
