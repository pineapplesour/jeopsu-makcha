"""화면 시험과 스크린샷. 사용: python e2e/smoke.py 주소 그림폴더 phone|small|desk"""
import os,sys
from playwright.sync_api import sync_playwright
base,out=sys.argv[1:3]; os.makedirs(out,exist_ok=True)
fails=[]
def ck(n,c):
    print("ok " if c else "FAIL",n); 
    if not c: fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
    for name,w,h,sc in [v for v in [("phone",390,844,2),("small",320,640,1),("desk",1280,900,1)] if v[0]==sys.argv[3]]:
        ctx=b.new_context(viewport={"width":w,"height":h},device_scale_factor=sc,locale="ko-KR",timezone_id="Asia/Seoul")
        ctx.clock.install(time="2026-12-28T17:05:00+09:00"); pg=ctx.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
        pg.goto(base+"/"); pg.wait_for_function("document.querySelector('#clock').textContent=='17:05'"); pg.evaluate("document.fonts.ready")
        ck(name+" 첫 화면에 결과가 보임",pg.locator("#board .sum").bounding_box()["y"]<h)
        pg.screenshot(path=f"{out}/{name}-1.png"); pg.screenshot(path=f"{out}/{name}-1full.png",full_page=True) if name!="small" else 0
        for u in ["/","/all/","/found/","/ent/busan-haeundae/","/pediatrics/seoul-nowon/%ED%95%98%EB%8A%98%EB%B3%84%EC%86%8C%EC%95%84%EC%B2%AD%EC%86%8C%EB%85%84%EA%B3%BC%EC%9D%98%EC%9B%90-seoul-nowon/"]:
            r=pg.goto(base+u); ck(f"{name} {u[:22]} 200·넘침 없음",r.status==200 and pg.evaluate("document.documentElement.scrollWidth<=innerWidth"))
            if name!="small" and u!="/all/": pg.screenshot(path=f"{out}/{name}-{['/','/found/','/ent/busan-haeundae/'].index(u)+2 if u in ['/','/found/','/ent/busan-haeundae/'] else 5}.png",full_page=u.count('/')>3)
        ck(name+" 병원 막차 시각",pg.locator("#big b").inner_text()=="21:10")
        with pg.expect_download() as d: pg.click("#cal")
        ck(name+" 달력 저장","T211000" in open(d.value.path()).read())
        if name=="phone":
            pg.goto(base+"/"); s0=pg.locator(".sum").inner_text(); pg.evaluate("e=document.querySelector('[name=time]');e.value=1170;e.dispatchEvent(new Event('input',{bubbles:true}))"); ck("시각 바꾸면 결과 바뀜",pg.locator(".sum").inner_text()!=s0)
            pg.click("[data-save] >> nth=0"); ck("단골역 보임",pg.locator("#mine li").count()==1)
            pg.click("#now"); pg.select_option("[name=region]","busan-haeundae"); pg.wait_for_function("document.title.includes('해운대')"); ck("동네 바꾸기",True); pg.reload(); pg.wait_for_function("document.title.includes('해운대')"); ck("고른 동네 기억",True)
            pg.select_option("[name=when]","4"); ck("새해 첫날 표시","새해 첫날" in pg.locator(".sum").inner_text()); pg.screenshot(path=f"{out}/phone-6.png")
            pg.route("**/data/**",lambda r:r.abort()); pg.select_option("[name=region]","jeju"); pg.wait_for_selector("#retry"); ck("오류 안내",True); pg.screenshot(path=f"{out}/phone-7.png")
        ck(name+" 오류 없음 "+str(errs[:2]),not errs)
        ctx.close()
    r=b.new_page().goto(base+"/none/"); ck("404",r.status==404); b.close()
print("FAILS",len(fails),fails)
