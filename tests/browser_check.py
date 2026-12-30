"""Run from the project root with python -m tests.browser_check."""
from threading import Thread
from tempfile import TemporaryDirectory
from pathlib import Path
from time import monotonic
from server import Handler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright


def check(page):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(15000)
    page.goto(url)
    loc = page.locator
    click = page.click

    def run_and_review():
        click("#run")
        page.wait_for_selector("dialog[open] #snapshot")
        assert page.inner_text("#dialogTitle") == "Simulation complete"
        if page.is_visible(".metrics"):
            assert page.inner_text(".lost-power").removesuffix(" lost") in page.inner_text(".loss-note")
            assert page.inner_text(".power-efficiency").split()[0] in page.inner_text("#snapshot")
            for i, power in enumerate(loc(".port-pair strong").all_inner_texts()):
                assert abs(float(power.split()[0])-float(page.inner_text(f".port{i} strong").split()[0])) < .00051
        click("#seeRun")

    def ready():
        page.wait_for_selector("#status.ok")
        assert page.is_visible("#drawing")

    assert page.is_visible("#home") and not page.is_visible("#drawing")
    click("#pauseArt")
    assert loc("#pauseArt").get_attribute("aria-label") == "Play light animation"
    click(".hero-links .start")
    click("#beginTour")
    assert page.is_disabled("#prevTip")
    click("#nextTip")
    assert "inputs" in page.inner_text("#tipTitle")
    page.keyboard.press("ArrowRight")
    assert "joint" in page.inner_text("#tipTitle")
    click("#prevTip")
    assert "inputs" in page.inner_text("#tipTitle")
    click("#skipTour")
    page.wait_for_selector("#tour",state="detached")
    assert page.is_visible("#controls") and not page.is_visible("main")
    assert page.is_visible("#setupTitle") and page.is_visible(".setup-wave")
    assert loc(".number").first.evaluate("e=>getComputedStyle(e).colorScheme") == "dark"
    page.fill('[name="power1"]',"2")
    click("#guide")
    page.keyboard.press("Escape")
    assert page.input_value('[name="power1"]') == "2"
    assert not page.is_visible("#tour")
    run_and_review()
    ready()
    assert not page.is_visible(".setup-wave")
    click("#summary")
    assert "2 mW in" in page.inner_text(".run-context")
    page.keyboard.press("Escape")
    assert not page.is_visible("#snapshot")
    assert loc("#chart").evaluate("""chart => {
        const curves = chart.querySelectorAll('polyline')
        const dots = chart.querySelectorAll('.legend i')
        return curves.length === 2 && [...curves].every((line,i) =>
            getComputedStyle(line).stroke === getComputedStyle(dots[i]).backgroundColor)
    }""")
    outputs = loc(".metrics .port0 strong, .metrics .port1 strong").all_inner_texts()
    page.set_viewport_size(dict(width=1366,height=768))
    click('nav button:has-text("3D lab")')
    assert page.is_visible("#layers") and not page.is_visible("aside")
    page.wait_for_function("document.querySelector('.model-results').getBoundingClientRect().bottom <= innerHeight")
    assert loc("#drawing").evaluate("el=>el.clientHeight>200")
    power = float(loc(".model-results b").first.inner_text().split()[0])
    assert abs(power - float(outputs[0].split()[0])) < .00051
    page.go_back()
    page.set_viewport_size(dict(width=1280,height=720))
    ready()
    assert page.input_value('[name="power1"]')=="2"
    assert page.is_visible('.lossMode [data-value="Automatic"].active')
    page.fill('[name="power1"]',"10")
    run_and_review()
    ready()
    for method, term in (("fusion","Taper mode leakage"),("polish","Surface scattering")):
        click(f'[data-value="{method}"]')
        ready()
        assert not page.is_visible("dialog[open]")
        assert term in page.inner_text(".budget")
        assert "µW" in page.inner_text(".lost-power")
        estimated = float(page.inner_text(".power-efficiency").split("%")[0])
        click('[data-value="Manual"]')
        ready()
        assert term not in page.inner_text(".budget")
        assert estimated < float(page.inner_text(".power-efficiency").split("%")[0]) < 100
        click('[data-value="Automatic"]')
        ready()
        assert float(page.inner_text(".power-efficiency").split("%")[0]) == estimated
    page.select_option('[name="ends"]',"Mated ends")
    ready()
    page.fill('[name="endGap"]',"2")
    run_and_review()
    ready()
    assert "End reflection" in page.inner_text(".budget")
    click("#reset")
    ready()
    # Exercise the optional measured joint allowance in the loss callouts.
    click('#controls summary:has-text("Measured loss allowances")')
    page.fill('[name="radiation"]', "0.08")
    run_and_review()
    ready()
    click('#controls summary:has-text("Fiber loss geometry")')
    baseline = float(page.inner_text(".port0 strong").split()[0])
    page.fill('[name="bendRadius1"]', "15")
    page.fill('[name="bendTurns1"]', "2")
    run_and_review()
    ready()
    assert "Ideal step-index LP01 macrobend estimate" in page.inner_text("#view")
    assert float(page.inner_text(".port0 strong").split()[0]) < baseline
    page.fill('[name="bendRadius1"]', "0")
    page.fill('[name="bendTurns1"]', "0")
    run_and_review()
    ready()
    def seek(pos):
        loc("#position").evaluate("""(el,p)=>{
            el.value=p
            el.dispatchEvent(new Event('input'))
        }""",pos)

    # Verify that frames actually change and pause leaves the canvas stable.
    def wait_for_motion():
        deadline = monotonic()+5
        while int(page.input_value("#position")) <= 10:
            assert monotonic()<deadline, "Light playback did not advance"
            page.wait_for_timeout(40)
    wait_for_motion()
    bitmap = "()=>document.querySelector('#light').toDataURL()"
    first = page.evaluate(bitmap)
    page.wait_for_timeout(180)
    click("#toggleLight")
    paused = page.evaluate(bitmap)
    assert paused != first
    page.wait_for_timeout(100)
    assert paused == page.evaluate(bitmap)
    seek(0)
    assert loc("#guided span").all_text_contents()==["1.000","0.000"]
    click("#fullscreen")
    page.wait_for_selector("#geometry.expanded")
    assert loc("#geometry").bounding_box()["width"] == page.viewport_size["width"]
    click("#zoomIn")
    assert page.inner_text("#zoomLevel")=="125%"
    click("#resetView")
    click("#focusJoint")
    assert page.is_visible("#jointData")
    assert loc("#flowDots circle").count()>0
    seek(175)
    assert "1 → 2" in page.inner_text(".exchange")
    seek(560)
    assert "2 → 1" in page.inner_text(".exchange")
    assert abs(float(page.inner_text(".channel strong:nth-of-type(1)").split()[0])-
               float(loc("#guided span").first.text_content()))<1e-5
    click("#zoomIn")
    box=loc("#drawing").bounding_box()
    page.mouse.click(box["x"]+box["width"]/2,box["y"]+box["height"]/2)
    assert abs(int(page.input_value("#position"))-500)<=2
    assert "2.60 mm" in page.inner_text("#location")
    def inspect_3d():
        # Swapping the diagram must not jump to an overview or restart time.
        pos=page.input_value("#position")
        powers=loc("#guided span").all_text_contents()
        click('[data-view="3D"]')
        assert page.is_visible("#layers") and page.is_visible("#jointData")
        assert page.input_value("#position")==pos
        initial=page.evaluate(bitmap)
        bounds=loc("#drawing").bounding_box()
        x=bounds["x"]+bounds["width"]/2
        y=bounds["y"]+bounds["height"]/2
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+75,y+32,steps=4)
        page.mouse.up()
        assert page.evaluate(bitmap)!=initial
        click("#endView")
        assert loc("#endView").get_attribute("aria-pressed")=="true"
        click("#resetView")
        for layer in ("spread","shell","core","flow"):
            button=f'[data-layer="{layer}"]'
            before=page.evaluate(bitmap)
            click(button)
            assert page.evaluate(bitmap)!=before,layer
        assert "Exploded view" in page.inner_text("#sceneNote")
        assert page.input_value("#position")==pos
        assert loc("#guided span").all_text_contents()==powers
        for layer in ("spread","shell","core","flow"):
            click(f'[data-layer="{layer}"]')
        click('[data-view="Top"]')
        assert not page.is_visible("#layers") and page.is_visible("#jointData")
        assert page.input_value("#position")==pos

    inspect_3d()
    click("#largest")
    assert page.is_visible("dialog")
    click("#close")
    click("#focusJoint")
    assert not page.is_visible("#jointData")
    seek(0)
    click("#fullscreen")
    page.wait_for_selector("#geometry.expanded",state="detached")
    assert page.input_value("#position")=="0"
    seek(1000)
    assert loc("#guided span").all_text_contents()==[
        page.inner_text(f".port{i} strong").split()[0] for i in range(2)]
    assert "Joint" in page.inner_text("#largest")
    click("#largest")
    assert "Radiation" in page.inner_text("dialog")
    click("#close")
    click("#markers")
    assert loc("#markers").get_attribute("aria-pressed")=="false"
    click("#markers")
    page.select_option("#speed","2")
    click("#replay")
    wait_for_motion()
    assert int(page.input_value("#position")) < 500
    page.select_option("#speed","1")
    page.select_option('[data-unit="power1"]',"dBm")
    assert page.input_value('[name="power1"]') == "0"
    page.fill('[name="power1"]',"10")
    run_and_review()
    ready()
    assert "10.000 mW" in page.inner_text("#geometry")

    def check_formulas(expected):
        powers = [page.inner_text(f".port{i} strong") for i in range(2)]
        click('nav button:has-text("Formulas")')
        assert page.is_visible("#direct") and not page.is_visible("#worked")
        assert "mW" not in page.inner_text("#direct")
        assert loc(".eq-grid>div").count() == 6
        click("#moreTab")
        assert not page.is_visible("#direct")
        assert loc(".eq-port strong").all_inner_texts() == powers
        assert expected in page.inner_text("#formulas")
        assert loc(".eq-step").count() == 6
        assert "NaN" not in page.inner_text("#worked")
        click('#worked summary:has-text("Direct output equations")')
        direct = loc('#worked details:has(summary:text("Direct output equations"))')
        output_rows = direct.locator("dl>div").filter(has_text="Output")
        for i, value in enumerate(powers):
            result = output_rows.nth(i).locator("dd").last.inner_text()
            assert abs(float(result.split()[0])-float(value.split()[0])) <= 0.00051

    check_formulas("Input 10 mW")
    assert loc("#worked tbody tr").count() == 240
    page.press("#moreTab","ArrowLeft")
    click('.eq-reference summary:has-text("Fused taper")')
    assert "sin²" in page.inner_text(".eq-reference")
    click("#moreTab")
    page.fill('[name="power1"]', "0")
    run_and_review()
    page.wait_for_selector("#view:not(.stale) #formulas")
    assert page.is_visible("#worked")
    assert "Input 1 mW" in page.inner_text("#worked")
    click('nav button:has-text("Simulator")')
    click("#reset")
    ready()
    page.select_option('[name="profile"]', "Exponential taper")
    ready()
    assert "Uniform waist" in page.inner_text("#view")
    click('nav button:has-text("Lab validation")')
    page.check('[name="fitLength"]')
    page.fill("textarea","id,set,wave_nm,input_mw,out1_mw,out2_mw\na,calibration,1550,1,.5,.4\nb,validation,1550,1,.5,.4")
    click("#workflow .primary")
    # A short 1 mm taper predicts less transmission than this calibration.
    # Fitting would require gain. Keep the rejection, then try a passive fit.
    page.wait_for_selector('#error:has-text("requires gain")')
    page.fill("textarea","id,set,wave_nm,input_mw,out1_mw,out2_mw\na,calibration,1550,1,.2,.15\nb,validation,1550,1,.2,.15")
    click("#workflow .primary")
    page.wait_for_selector("#usefit")
    assert "1 of 1" in page.inner_text("#analysis")
    click('nav button:has-text("Simulator")')
    page.select_option('[name="profile"]', "Hot-zone taper")
    page.wait_for_selector("#alert")
    page.fill('[name="zone"]', "3")
    page.fill('[name="speed"]', "0.5")
    page.fill('[name="duration"]', "20")
    run_and_review()
    ready()
    assert "13 mm" in page.inner_text("#view")
    click('[data-value="polish"]')
    ready()
    check_formulas("Supplied cross fraction")
    assert all(float(value.split()[0]) > 0 for value in loc(".eq-port strong").all_inner_texts())
    click('nav button:has-text("Simulator")')
    page.select_option('[name="polishModel"]', "Mode overlap")
    ready()
    assert "outside the near-parallel model" in page.inner_text("#view")
    check_formulas("Integrated phase")
    click("#directTab")
    click('.eq-reference summary:has-text("Side-polished")')
    assert "Three-port loss" in page.inner_text(".eq-reference")
    click('nav button:has-text("Lab validation")')
    click("#crossingLab")
    page.fill("textarea","psi_deg,cross_sum_au\n0,1\n90,.6\n45,.8")
    click("#workflow .primary")
    page.wait_for_selector("#analysis table")
    assert "Relative response only" in page.inner_text("#analysis")
    click("#backLab")
    click('nav button:has-text("Simulator")')
    page.fill('[name="angle"]', "0")
    run_and_review()
    ready()
    assert "LP01 mode overlap" in page.inner_text("#view")
    check_formulas("Side-polished")
    click('nav button:has-text("Simulator")')
    click("#reset")
    ready()
    for view in ["Side","Section","3D","Top"]:
        click(f'[data-view="{view}"]')
    click('[data-value="2×2"]')
    ready()
    page.select_option('select[name="launch"]', "Coherent")
    ready()
    page.fill('[name="phase"]', "90")
    assert page.is_disabled("#save")
    run_and_review()
    ready()
    check_formulas("φ = 90°")
    assert "Single input only" in page.inner_text("#worked")
    click('nav button:has-text("Simulator")')
    ready()
    if not page.is_visible('[name="radiation"]'):
        click('#controls summary:has-text("Measured loss allowances")')
    page.fill('[name="radiation"]', "0.08")
    run_and_review()
    ready()
    # Manufacturing is independent of the optical playback. Exercise
    # the fused sequence in full screen, then change method in place.
    def process_seek(pos):
        loc("#processPosition").evaluate("""(el,p)=>{
            el.value=p
            el.dispatchEvent(new Event('input'))
        }""",pos)

    def check_finished_optics():
        for i in range(2):
            assert page.inner_text(f"#processOut{i+1}")==page.inner_text(f".port{i} strong").split()[0]
        assert page.inner_text("#processLoss").split()[0]==page.inner_text(".metrics article:last-child strong").split()[0]

    click("#manufacture")
    deadline = monotonic()+5
    while int(page.input_value("#processPosition")) <= 15:
        assert monotonic()<deadline, "Manufacturing playback did not advance"
        page.wait_for_timeout(40)
    click("#playProcess")
    assert not page.is_visible("#light")
    assert page.is_visible("#processCanvas")
    click("#fullscreen")
    page.wait_for_selector("#geometry.expanded")
    click("#chapters button:nth-child(2)")
    build_bitmap = "()=>document.querySelector('#processCanvas').toDataURL()"
    heating = page.evaluate(build_bitmap)
    initial_loss = page.inner_text("#processLoss")
    initial_coupling = page.inner_text("#processCross")
    assert page.is_visible("#processMeter")
    page.wait_for_timeout(120)
    assert heating == page.evaluate(build_bitmap)
    click("#nextStep")
    click("#nextStep")
    assert "grips pull" in page.inner_text("#processAction")
    assert page.input_value("#processPosition")=="3550"
    stretching = page.evaluate(build_bitmap)
    assert stretching != heating
    assert page.inner_text("#processCross")!=initial_coupling
    assert page.inner_text("#processLoss")!=initial_loss
    assert "Net" in page.inner_text("#exchangeLabel")
    click("#processLight")
    assert not page.is_visible("#processMeter")
    click("#processLight")
    assert page.input_value("#processPosition")=="3550"
    assert page.is_visible("#processMeter")
    bounds=loc("#drawing").bounding_box()
    x,y=bounds["x"]+bounds["width"]/2,bounds["y"]+bounds["height"]/2
    page.mouse.move(x,y)
    page.mouse.down()
    page.mouse.move(x+62,y-50,steps=3)
    page.mouse.up()
    assert stretching != page.evaluate(build_bitmap)
    click("#zoomIn")
    assert page.inner_text("#zoomLevel")=="125%"
    click("#resetView")
    assert page.input_value("#processPosition")=="3550"
    click("#fullscreen")
    page.wait_for_selector("#geometry.expanded",state="detached")
    process_seek(6000)
    check_finished_optics()
    click('[data-value="polish"]')
    ready()
    assert "Polish 1" in page.inner_text("#chapters")
    process_seek(1450)
    assert "r₁" in page.inner_text("#processDimensions")
    polished = page.evaluate(build_bitmap)
    click("#nextStep")
    assert "r₂" in page.inner_text("#processDimensions")
    assert page.evaluate(build_bitmap) != polished
    process_seek(4200)
    assert page.inner_text("#processLoss")==initial_loss
    assert page.inner_text("#processCross")=="0.0%"
    process_seek(4700)
    joining_loss = float(page.inner_text("#processLoss").split()[0])
    assert float(initial_loss.split()[0])<joining_loss
    process_seek(6000)
    assert joining_loss<float(page.inner_text("#processLoss").split()[0])
    check_finished_optics()
    assert "90°" in page.inner_text("#processDimensions")
    assert page.is_disabled("#nextStep")
    click("#replayProcess")
    deadline = monotonic()+5
    while int(page.input_value("#processPosition")) >= 900:
        assert monotonic()<deadline, "Manufacturing replay did not restart"
        page.wait_for_timeout(40)
    click("#inspectAssembly")
    assert page.is_visible("#layers") and page.is_visible("#light")
    assert not page.is_visible("#processCanvas")
    click("#focusJoint")
    click('[data-view="Top"]')
    assert "Projected overlap" in page.inner_text("#view")
    check_formulas("2×2 · Side-polished")
    assert "φ = 90°" in page.inner_text("#worked")
    desktop = page.viewport_size
    page.set_viewport_size(dict(width=390,height=800))
    assert loc("#worked").evaluate("el=>el.scrollWidth<=el.clientWidth")
    click("#directTab")
    click('.eq-reference summary:has-text("Side-polished")')
    assert loc("#formulas").evaluate("el=>el.scrollWidth<=el.clientWidth")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.set_viewport_size(desktop)
    click('nav button:has-text("Simulator")')
    page.fill('[name="depth1"]', "61")
    click("#run")
    page.wait_for_selector("#alert")
    assert not page.is_visible("#snapshot")
    assert "core" in page.inner_text("#alert")
    click('[data-value="1×2"]')
    page.fill('[name="depth1"]', "55")
    run_and_review()
    ready()
    seek(490)
    assert loc("#guided span").last.text_content()=="0.000"
    seek(510)
    assert float(loc("#guided span").last.text_content())>0
    click("#focusJoint")
    assert "Net transfer at contact" in page.inner_text("#jointData")
    assert not loc("#probe").count()
    seek(0)
    assert loc("#guided span").last.text_content()=="0.000"
    seek(1000)
    assert float(loc("#guided span").last.text_content())>0
    inspect_3d()
    click("#focusJoint")
    click('[data-view="3D"]')
    click("#focusJoint")
    assert page.is_visible("#layers")
    click("#replay")
    wait_for_motion()
    click("#focusJoint")
    click('[data-view="Top"]')
    click('nav button:has-text("Design studies")')
    page.select_option('[name="y"]',"r1")
    page.fill('[name="count"]', "3")
    click("#workflow .primary")
    page.wait_for_selector(".heat")
    assert loc(".heat rect").count() == 9
    page.select_option('[name="method"]',index=1)
    click("#workflow .primary")
    page.wait_for_selector("#studyplot svg")
    click('nav button:has-text("Lab validation")')
    page.fill("textarea","id,set,wave_nm,input_mw,out1_mw,out2_mw\nA,calibration,1550,1,.6,.2\nB,validation,1550,1,.5,.3")
    click("#workflow .primary")
    page.wait_for_selector("#usefit")
    assert "0.1" in page.inner_text("#analysis")
    click("#usefit")
    ready()
    click('nav button:has-text("Lab validation")')
    page.fill("textarea","id,set,wave_nm,input_mw,out1_mw,out2_mw,r1\nA,calibration,1550,1,.6,.2,20\nB,calibration,1550,1,.5,.3,30")
    click("#workflow .primary")
    click("#usefit")
    ready()
    assert "Interpolated cross transfer" in page.inner_text("#view")
    click("#clearcurve")
    ready()
    page.once("dialog", lambda dialog: dialog.accept("Test run"))
    click("#save")
    click('nav button:has-text("Saved runs")')
    assert "Test run" in page.inner_text("#view")
    click('button[data-row="0"]')
    ready()
    click("#reset")
    ready()
    if not page.is_visible('[name="reflection"]'):
        click('summary:has-text("Measured loss allowances")')
    page.fill('[name="reflection"]',"100")
    run_and_review()
    click("#summary")
    assert "No output to split" in page.inner_text("#snapshot")
    click("#close")
    ready()
    seek(900)
    assert loc("#guided span").all_text_contents()==["0.000","0.000"]
    assert "Reflection" in page.inner_text("#largest")
    click("#reset")
    ready()
    click("#export")
    with page.expect_download() as download:
        click("#json")
    assert download.value.suggested_filename.endswith(".json")
    click("#close")
    click('nav button:has-text("Saved runs")')
    with page.expect_file_chooser() as chooser:
        click("#import")
    chooser.value.set_files(download.value.path())
    ready()
    click("#export")
    click("#report")
    with TemporaryDirectory() as tmp:
        report = Path(tmp)/"report.pdf"
        page.pdf(path=str(report), format="A4")
        assert report.stat().st_size > 5000
    for width in (1366,390):
        page.set_viewport_size(dict(width=width,height=800))
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.evaluate("document.querySelector('#geometry').requestFullscreen=undefined")
    click("#fullscreen")
    click("#focusJoint")
    assert page.is_visible("#jointData")
    click('[data-view="3D"]')
    assert page.is_visible("#layers")
    assert loc("#geometry").evaluate("p=>p.scrollWidth<=p.clientWidth")
    page.keyboard.press("Escape")
    page.wait_for_selector("#geometry.expanded",state="detached")
    page.emulate_media(reduced_motion="reduce")
    click("#manufacture")
    assert page.is_visible("#processBar")
    assert loc("#geometry").evaluate("p=>p.scrollWidth<=p.clientWidth")
    assert loc("#playProcess").get_attribute("aria-label")=="Play manufacturing"
    assert page.is_visible("#processMeter")
    click("#manufacture")
    assert page.is_visible("#layers")
    click("header .brand")
    assert loc("#pauseArt").get_attribute("aria-label") == "Play light animation"
    for method in ("polish", "fusion"):
        click(f'[data-process="{method}"]')
        page.wait_for_selector("#processBar")
        assert page.is_visible("#playProcess") and not page.is_visible("aside")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        click("#morePages")
        click('nav button:has-text("Formulas")')
        assert page.is_visible("#formulas")
        click("header .brand")
    click(".hero-links .start")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    assert loc("#controls").evaluate("el=>getComputedStyle(el).animationName") == "none"
    assert not page.is_visible("#welcome")
    click("header .brand")
    click("#startTour")
    total = int(page.inner_text("#tipCount").split()[-1])
    assert total >= 7
    for step in range(total):
        assert loc("#spot").evaluate("""spot=>{
            const s=spot.getBoundingClientRect(), c=document.querySelector('#coach').getBoundingClientRect()
            return s.height>0 && s.width>0 && c.right<=innerWidth && c.bottom<=innerHeight &&
                   (s.top>=c.bottom || s.bottom<=c.top || s.left>=c.right || s.right<=c.left)
        }""")
        click("#nextTip")
    page.wait_for_selector("#tour",state="detached")
    click("#guide")
    click("#reference")
    assert page.inner_text("#dialogTitle") == "Using Coupler Studio"
    click("#close")
    assert not errors, errors


if __name__ == "__main__":
    with ThreadingHTTPServer(("127.0.0.1",0),Handler) as server, sync_playwright() as p:
        url = f"http://127.0.0.1:{server.server_port}/"
        Thread(target=server.serve_forever,daemon=True).start()
        browser = p.chromium.launch(timeout=120000)
        try:
            check(browser.new_page())
            print("Browser workflows passed")
        finally:
            browser.close()
            server.shutdown()
