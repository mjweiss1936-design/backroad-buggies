def edit(p,rs):
    s=open(p,encoding='utf-8',newline='').read(); crlf='\r\n' in s; s=s.replace('\r\n','\n')
    for a,b in rs:
        assert s.count(a)==1,(p,s.count(a),a[:100]); s=s.replace(a,b)
    open(p,'w',encoding='utf-8',newline='').write(s.replace('\n','\r\n') if crlf else s)
edit('docs/PLAN.md',[
 ("- A long loop, three laps, up to 8 real players, no computer cars.","- One trip around the mountain, about two and a half minutes. No laps: three took too long for the kids. Up to 8 real players, no computer cars.\n- Trouble in every valley, so there is always something coming: an oil slick, a fallen tree you go off road for, a forest fire to weave through, a rockfall, a canyon to jump, a burning truck, a building site to go around or straight through. Cones there cost speed. `TROUBLE` in `world.js` sets where and what.\n- A little mist that drifts low along the horizon."),
 ("- Solo races are against a ghost of your best lap.","- Solo races are against a ghost of your best run.\n- The canyon needs about 75 km/h. Fall in and a new car waits on the far side 3 s later. Little drivers get full gas and always make it.\n- Going around the building site and going through it take about the same time. Knocked cones stand up again after 13 s.\n- Fire hurts a car little by little. The results show everybody's longest jump."),
])
edit('README.md',[
 ("race three laps through six autumn valleys.","race once around a mountain, through six autumn valleys with trouble in each: oil, a fallen tree, a forest fire, a rockfall, a canyon to jump, a burning truck and a building site."),
 ("one race: laps, wrecks, camera","one race: progress, jumps, wrecks, camera"),
 ("`look.js`, `land.js`, `wood.js`, `fx.js`,","`look.js`, `land.js`, `wood.js`, `trouble.js`, `fx.js`,"),
 ("- `/test/drive.html`: ","- `/test/drive.html`: `await import('/test/jump.js'); jumps()` sends every car over every ramp at several speeds. "),
])
