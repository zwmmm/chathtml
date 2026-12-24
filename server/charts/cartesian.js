function cartesian({spec: s, rows, width, height, el, tip, color, format, exact, legend, hidden}) {
  const {type, series, uncertainty: u, annotations = [], referenceLines = [], referenceBands = []} = s;
  const horizontal = type.startsWith("horizontal"), bar = /bar/i.test(type);
  const stacked = /stacked/i.test(type), percent = type.endsWith("100");
  const spark = type === "sparkline", scatter = type === "scatter", line = type === "line";
  const area = /area/i.test(type), right = s.yAxisPosition === "right";
  const x = horizontal ? s.y : s.x, y = horizontal ? s.x : s.y;
  const measures = [y].flat(), single = measures.length === 1 && series === undefined;
  const allowed = new Set([
    "type", "x", "y", "series", "xLabel", "yLabel", "startAtZero", "yAxisPosition",
    horizontal ? "xDomain" : "yDomain",
    ...(!spark ? ["colors"] : []), ...(!percent ? ["valueFormat"] : []),
    ...(scatter ? ["fit"] : ["showValues", "showLegend", "valueDecimals"]),
    ...(bar ? ["sortOrder"] : []), ...(line || scatter ? ["xScale", "xDomain"] : []),
    ...(line || scatter || type === "area" ? ["yScale"] : []),
    ...(single && !stacked && !spark ? ["annotations", "rowId", "referenceLines", "referenceBands",
      ...(!area ? ["uncertainty"] : [])] : [])
  ]);
  const finite = Number.isFinite, name = v => typeof v === "string" && v.trim();
  function check(valid, reason) {
    if (!valid) throw new Error("Invalid " + type + ": " + reason);
  }
  check(Object.keys(s).every(k => allowed.has(k)), "unsupported option");
  check(name(x) && measures.length && measures.every(name) && new Set(measures).size === measures.length &&
    !measures.includes(x) && (!scatter || name(y)) && (series === undefined ||
      (name(series) && name(y) && series !== x && series !== y)), "fields");
  for (const k of ["showValues", "showLegend", "startAtZero"]) check(!(k in s) || typeof s[k] === "boolean", k);
  for (const k of ["xLabel", "yLabel", "rowId"]) check(!(k in s) || name(s[k]), k);
  check([undefined, "left", "right"].includes(s.yAxisPosition) &&
    [undefined, "original", "ascending", "descending"].includes(s.sortOrder) &&
    [undefined, "linear", "quadratic"].includes(s.fit) &&
    [s.xScale,s.yScale].every(v => [undefined, "linear", "log"].includes(v)), "axis or order");
  const logX = s.xScale === "log", logY = s.yScale === "log";
  check(!logY || !s.startAtZero, "log baseline");
  const validLabel = v => name(v) && v.length <= 160;
  if ("uncertainty" in s) check(u && name(u.lower) && name(u.upper) &&
    new Set([u.lower,u.upper,x,measures[0]]).size === 4 &&
    (u.style === "bars" || line && u.style === "band") && (u.label === undefined || validLabel(u.label)), "uncertainty");
  const keys = series ? [...new Set(rows.map(r => r[series]))] : measures;
  check(keys.every(k => name(k) && k !== x), "series");
  const byX = new Map(), ids = new Map(), values = [];
  const identity = v => finite(v) || name(v) && v.length <= 300;
  for (const row of rows) {
    const a = row[x];
    check(finite(a) || name(a) && !(scatter && finite(Number(a))), x);
    if (!byX.has(a)) byX.set(a, {a, points: [], total: 0, occupied: new Set()});
    const group = byX.get(a);
    if (s.rowId) {
      const id = row[s.rowId];
      check(identity(id) && !ids.has(id), "rowId");
      ids.set(id, row);
    }
    for (const field of measures) {
      const key = series ? row[series] : field, v = row[field];
      check(scatter ? !group.points.length || !u && finite(a) : !group.occupied.has(key), "duplicate coordinate");
      group.occupied.add(key);
      check(v === null ? !stacked && !scatter && !(bar && u) : finite(v) &&
        (!logY || v > 0) && (!stacked || v >= 0), field);
      const point = {row, key, v};
      if (u) {
        const lo = row[u.lower], hi = row[u.upper];
        check(v === null ? lo === null && hi === null : finite(lo) && finite(hi) &&
          lo <= v && v <= hi && (!logY || lo > 0), "bounds");
        if (v !== null) values.push(lo, hi);
        Object.assign(point, {lo, hi});
      }
      group.points.push(point);
      if (v !== null) {
        group.total += v;
        values.push(v);
      }
    }
  }
  const groups = [...byX.values()], n = groups.length;
  const numeric = groups.every(g => finite(g.a)), continuous = !bar && numeric;
  const dates = !bar && !scatter && groups.every(g => /^\d{4}-\d\d/.test(g.a) && finite(Date.parse(g.a)));
  check(numeric || groups.every(g => name(g.a)), "mixed coordinates");
  check(continuous || !(s.xScale || !horizontal && s.xDomain), "numeric x required");
  check(!bar || n <= (horizontal ? 38 : 40) && (!horizontal || height >= 40 + n * 20), "bar count or height");
  for (const g of groups) {
    check(scatter || g.occupied.size === keys.length, "incomplete series");
    if (stacked) {
      check(finite(g.total) && (!percent || g.total > 0), "stack total");
      values.push(g.total);
    }
  }
  if (bar && s.sortOrder && s.sortOrder !== "original")
    groups.sort((a,b) => (a.total - b.total) * (s.sortOrder === "ascending" ? 1 : -1));
  if (continuous || dates) groups.sort((a,b) => dates ? Date.parse(a.a) - Date.parse(b.a) : a.a - b.a);
  groups.forEach((g,i) => { g.coord = continuous ? g.a : dates ? Date.parse(g.a) : i; });
  const coords = groups.map(g => g.coord);
  for (const array of [referenceBands, referenceLines, annotations])
    check(Array.isArray(array) && array.length <= 8 && array.every(r => validLabel(r.label)), "overlays");
  function position(a) {
    if (continuous) return a;
    if (typeof a !== "string") return;
    if (byX.has(a)) return byX.get(a).coord;
    const t = dates ? Date.parse(a) : NaN;
    if (t > coords[0] && t < coords[n-1]) return t;
  }
  const refs = [];
  for (const r of [...referenceBands, ...referenceLines]) {
    const across = r.axis === "x" && !horizontal, band = referenceBands.includes(r);
    check(across ? (line || scatter) && (continuous || line && !band) :
      r.axis === (horizontal ? "x" : "y"), "reference axis");
    let a = band ? r.from : r.value, b = band ? r.to : undefined;
    if (across && !band && !continuous) {
      if (r.between) {
        const [p,q] = r.between, f = r.fraction ?? 0.5;
        check(Array.isArray(r.between) && r.between.length === 2 && p !== q && byX.has(p) && byX.has(q) && a === undefined &&
          finite(f) && f >= 0 && f <= 1, "anchors");
        a = position(p)*(1-f) + position(q)*f;
      } else a = position(a);
    }
    check(finite(a) && (!band || finite(b) && a < b) &&
      (!("fraction" in r) || r.between) && (!r.between || across && !continuous && !band), "reference");
    (across ? coords : values).push(...(band ? [a,b] : [a]));
    refs.push({across, a, b, label:r.label});
  }
  const labels = new Map(), annotationIds = new Set();
  for (const r of annotations) {
    check(r.kind === "point" && name(r.id) && r.id.length <= 100 && !annotationIds.has(r.id) &&
      r.field === measures[0] && ("at" in r) !== ("rowId" in r), "annotation");
    annotationIds.add(r.id);
    if ("at" in r) check((name(r.at) || finite(r.at)) && byX.get(r.at)?.points.length === 1, "point");
    else check(s.rowId && identity(r.rowId), "annotation rowId");
    const row = "at" in r ? byX.get(r.at).points[0].row : ids.get(r.rowId);
    if (row) labels.set(row, [...labels.get(row) || [], r.label]);
  }
  function scale(data, domain, log, zero, start, end) {
    if (!data.length) data = Array.isArray(domain) ? [...domain] : log ? [1,10] : [0,1];
    if (zero) data.push(0);
    const min = data.reduce((a,b) => Math.min(a,b)), max = data.reduce((a,b) => Math.max(a,b));
    if (domain !== undefined) check(Array.isArray(domain) && domain.length === 2 &&
      domain.every(finite) && domain[0] <= min && domain[1] >= max && domain[0] < domain[1], "domain");
    let [lo,hi] = domain || [min,max];
    check(!log || lo > 0, "nonpositive log scale");
    if (lo === hi) {
      if (log) { lo /= 2; hi *= 2; }
      else if (zero) hi = 1;
      else { lo -= 1; hi += 1; }
    }
    const project = log ? Math.log : v => v;
    const span = project(hi)-project(lo);
    check(finite(span) && span > 0, "scale range");
    const map = v => start + (end-start)*(project(v)-project(lo))/span;
    const tick = t => log ? Math.exp(Math.log(lo)+t*span) : lo+t*span;
    return {map, tick, lo, hi};
  }
  const noteHeight = percent || s.fit ? 16 : 0;
  const axisX = [s.xLabel, logX && "log"].filter(Boolean).join(" · ");
  const axisY = [s.yLabel, logY && "log"].filter(Boolean).join(" · ");
  const top = spark ? 6 : 16, bottom = height - (spark ? 6 : 26 + (axisX ? 16 : 0) + noteHeight);
  const margin = horizontal ? Math.min(width * 0.32, 112) : 54;
  const left = spark ? 6 : (right ? 15 : margin) + (axisY && !right ? 16 : 0);
  const end = width - (spark ? 6 : (right ? margin : 15) + (axisY && right ? 16 : 0));
  const w = end-left, h = bottom-top, step = (horizontal ? h : w)/n;
  const linear = scale(coords, horizontal ? undefined : s.xDomain, logX, false, left, end);
  const explicit = horizontal ? s.xDomain : s.yDomain;
  if (percent && explicit) check(explicit.length === 2 && explicit[0] === 0 && explicit[1] === 1, "share domain");
  const val = scale(percent ? [0,1] : values, explicit, logY,
    bar || stacked || (!logY && (s.startAtZero ?? (!explicit && !scatter && !spark))),
    horizontal ? left : bottom, horizontal ? end : top);
  const X = a => bar ? (horizontal ? top : left) + step*(a+0.5) : linear.map(a);
  const Y = val.map;
  const baseline = Math.max(val.lo, Math.min(0,val.hi));
  const mapPoint = (a,v) => horizontal ? [Y(v),X(a)] : [X(a),Y(v)];
  const textAt = (x,y,text,anchor="middle",room=Infinity,attrs={}) => {
    const size = Math.max(1,Math.floor(room/7));
    const full = String(text), clipped = full.length > size;
    const node = el("text",{x,y,"text-anchor":anchor,...attrs},clipped ? full.slice(0,size-1)+"…" : full);
    if (clipped) el("title",{},full,node);
    return node;
  };
  function rule(x1,y1,x2,y2,stroke="var(--grid)",extra={}) {
    el("line",{x1,y1,x2,y2,stroke,...extra});
  }
  const compact = new Intl.NumberFormat(undefined,{notation:"compact",maximumSignificantDigits:4});
  const share = new Intl.NumberFormat(undefined,{style:"percent", maximumFractionDigits:s.valueDecimals ?? 2});
  const tickPercent = new Intl.NumberFormat(undefined,{style:"percent", maximumFractionDigits:1});
  const display = v => percent ? share.format(v) : format(v);
  if (!spark) {
    const count = Math.max(2,Math.min(5,Math.floor(horizontal ? w/60 : h/35)));
    for (let i=0; i<=count; i++) {
      const v = val.tick(i/count), p = Y(v);
      const label = percent ? tickPercent.format(v) : s.valueFormat ? display(v) : compact.format(v);
      if (horizontal) {
        rule(p,top,p,bottom);
        textAt(p,bottom+16,label,i === count ? "end" : "middle",w/count);
      } else {
        rule(left,p,end,p);
        textAt(right ? end+6 : left-6,p+4,label,right ? "start" : "end", margin-6);
      }
    }
    if (val.lo < 0 && val.hi > 0) {
      if (horizontal) rule(Y(0),top,Y(0),bottom,"var(--secondary)");
      else rule(left,Y(0),end,Y(0),"var(--secondary)");
    }
    if (axisX) textAt((left+end)/2,bottom+34,axisX,"middle",w);
    if (axisY) {
      const x = right ? width-4 : 11, y = (top+bottom)/2;
      textAt(x,y,axisY,"middle",h,{transform:"rotate(-90 "+x+" "+y+")"});
    }
    if (percent) textAt(width/2,height-3,chartText("Shares reflect visible categories","占比按可见类别计算"),"middle",width);
    let last = -Infinity;
    for (const g of groups) {
      const p = X(g.coord);
      if (horizontal) textAt(right ? end+6 : left-6,p+4,g.a,right ? "start" : "end",margin-8);
      else if (p-last >= Math.min(56, Math.max(32,step-1))) {
        const nearLeft = p-left < 24, nearRight = end-p < 24;
        textAt(p,bottom+16,g.a,nearLeft ? "start" : nearRight ? "end" : "middle", Math.max(32,step));
        last = p;
      }
    }
  }
  for (const {across,a,b,label} of refs) {
    const vertical = across || horizontal, map = across ? X : Y;
    const p = map(a), q = b === undefined ? p : map(b);
    if (b !== undefined) {
      el("rect",{x:vertical?p:left,y:vertical?top:q,width:vertical?q-p:w,height:vertical?h:p-q,
        fill:"var(--secondary)",opacity:0.15});
    } else rule(vertical?p:left, vertical?top:p, vertical?p:end, vertical?bottom:p,
      "var(--secondary)",{"stroke-dasharray":"4 3"});
    textAt(vertical ? p : end, vertical ? top-4 : Math.max(11,p-4),label,vertical && p<width/2?"start":"end",w/2);
  }
  const visible = keys.filter(k => !hidden.has(k));
  const order = new Map(visible.map((key,i) => [key,i]));
  const colors = new Map(keys.map((k,i) => [k,color(k,i)]));
  if (s.showLegend !== false && (keys.length>1 || s.showLegend || series))
    for (const key of keys) legend(key, colors.get(key));
  const tracks = new Map(visible.map(k => [k,[]]));
  const notes = [];
  for (const g of groups) {
    const active = g.points.filter(pt => !hidden.has(pt.key));
    const total = active.reduce((sum,pt) => sum+pt.v,0);
    let sum = 0;
    g.tip = [g.a];
    g.points = active.sort((a,b) => order.get(a.key)-order.get(b.key));
    for (const pt of g.points) {
      const {key,v,row,lo,hi} = pt;
      const segment = percent && total > 0 ? v/total : v;
      pt.base = stacked ? sum : baseline;
      pt.end = stacked ? (sum += segment) : v;
      pt.label = v === null ? "—" : display(segment);
      pt.coord = g.coord;
      tracks.get(key).push(pt);
      const identity = scatter && name(row.name) ? row.name + " · " : "";
      g.tip.push(identity + key + ": " + (v === null ? "—" : exact(v) + (percent ? " (" + pt.label + ")" : "")));
      if (u && v !== null) g.tip.push((u.label || chartText("Interval","区间"))+": "+exact(lo)+" – "+exact(hi));
      if (labels.has(row)) g.tip.push(...labels.get(row));
    }
  }

  function curve(points, stroke, fill, opacity) {
    el("path",{d:"M"+points.join("L")+(fill ? "Z" : ""), stroke:stroke || "none",
      "stroke-width":2, "stroke-linejoin":"round", fill:fill || "none",opacity});
  }
  function trend(track, ink) {
    let run = [];
    function draw() {
      if (run.length > 1) {
        const points = run.map(pt => mapPoint(pt.coord,pt.end));
        if (area) curve(points.concat(run.slice().reverse().map(pt => mapPoint(pt.coord,pt.base))),
          null,ink, stacked ? 0.65 : 0.2);
        if (u?.style === "band") curve(run.map(pt => mapPoint(pt.coord,pt.hi))
          .concat(run.slice().reverse().map(pt => mapPoint(pt.coord,pt.lo))),null,ink,0.18);
        curve(points,ink,null,1);
      } else if (run.length) run[0].isolated = true;
      run = [];
    }
    for (const pt of track) {
      if (pt.v === null) draw();
      else run.push(pt);
    }
    draw();
  }
  // Project y onto a centered, orthogonal basis in the original (unlogged) units.
  function fit(track, ink) {
    const degree = s.fit === "linear" ? 1 : 2;
    const xs = track.map(pt => pt.coord), ys = track.map(pt => pt.v);
    if (!numeric || new Set(xs).size <= degree) return false;
    const mean = list => list.reduce((a,b) => a+b,0)/list.length;
    const dot = (a,b) => a.reduce((sum,v,i) => sum + v*b[i],0);
    const min = Math.min(...xs), max = Math.max(...xs), center = mean(xs);
    const z = xs.map(v => (v-center)/(max-min));
    const square = z.map(v => v*v);
    const a = mean(ys), b = dot(z,ys)/dot(z,z);
    const offset = mean(square), slope = dot(z,square)/dot(z,z);
    const second = v => v*v-offset-slope*v;
    const q = z.map(second);
    if (degree === 2 && dot(q,q) < 1e-12) return false;
    const c = degree === 2 ? dot(q,ys)/dot(q,q) : 0;
    if (![a,b,c].every(finite)) return false;
    let run = [];
    for (let i=0; i<=120; i++) {
      const x = min + (max-min)*i/120, t = (x-center)/(max-min);
      const y = a+b*t+c*second(t);
      if (y >= val.lo && y <= val.hi) run.push(mapPoint(x,y));
      else {
        if (run.length>1) curve(run,ink,null,0.8);
        run = [];
      }
    }
    if (run.length>1) curve(run,ink,null,0.8);
    return true;
  }
  const missing = [];
  for (const [key,track] of tracks) {
    if (scatter) {
      if (s.fit && !fit(track,colors.get(key))) missing.push(key);
    } else if (!bar) trend(track,colors.get(key));
  }
  if (missing.length) textAt(width/2,height-3,chartText("Fit unavailable: ","无法拟合 · ") + missing.join(", "),"middle",width);
  for (const g of groups) {
    const size = step * 0.78 / (stacked ? 1 : visible.length);
    g.points.forEach((pt,i) => {
      const {coord, v, key, base, end: value, row, hi, lo} = pt;
      if (v === null) return;
      const ink = bar && single && Object.hasOwn(s.colors || {},g.a) ? color(String(g.a)) : colors.get(key);
      const offset = bar && !stacked ? (i-(visible.length-1)/2)*size : 0;
      const a = X(coord)+offset, p = Y(value), q = Y(base);
      const px = horizontal ? p : a, py = horizontal ? a : p;
      const thickness = Math.min(size*0.95, 56);
      if (bar) {
        el("rect", {x:horizontal?Math.min(p,q):a-thickness/2, y:horizontal?a-thickness/2:Math.min(p,q),
          width:horizontal?Math.abs(q-p):thickness, height:horizontal?thickness:Math.abs(q-p),fill:ink});
      } else if (scatter || pt.isolated || n<=36 && !spark) {
        el("circle", {cx:px,cy:py,r:scatter?4:3,fill:ink,opacity:scatter?0.8:1});
      }
      if (u?.style === "bars") {
        if (horizontal) {
          rule(Y(lo),a,Y(hi),a,"var(--text)");
          for (const b of [lo,hi]) rule(Y(b),a-4,Y(b),a+4,"var(--text)");
        } else {
          rule(a,Y(lo),a,Y(hi),"var(--text)");
          for (const b of [lo,hi]) rule(a-4,Y(b),a+4,Y(b),"var(--text)");
        }
      }
      if (s.showValues && (!stacked || Math.abs(q-p)>14)) {
        const pos = stacked ? (p+q)/2 : p;
        const towardLeft = horizontal && pos > width-48;
        textAt(horizontal ? pos + (stacked ? 0 : towardLeft ? -5 : 5) : px,
          horizontal ? py+4 : Math.max(11,pos+(stacked ? 4 : -5)),pt.label,
          horizontal && !stacked ? towardLeft?"end":"start" : "middle",Infinity,{fill:"var(--text)"});
      }
      if (labels.has(row)) {
        el("circle",{cx:px,cy:py,r:5,stroke:ink,fill:"var(--bg)","stroke-width":2});
        notes.push({px,py,text:labels.get(row).join(" · ")});
      }
    });
  }
  for (const {px,py,text} of notes) {
    const flip = px > width/2;
    textAt(px+(flip?-7:7),py < 26 ? py+16 : py-7,text,flip?"end":"start",width/2-10,
      {fill:"var(--text)",stroke:"var(--bg)","stroke-width":3,"paint-order":"stroke"});
  }

  // One target per coordinate keeps coincident observations reachable.
  groups.forEach((g,i) => {
    if (g.tip.length === 1) return;
    const start = i ? (X(groups[i-1].coord)+X(g.coord))/2 : horizontal ? top : left;
    const stop = i+1<n ? (X(groups[i+1].coord)+X(g.coord))/2 : horizontal ? bottom : end;
    tip(el("rect",{x:horizontal?left:start,y:horizontal?start:top,
      width:horizontal?w:stop-start,height:horizontal?stop-start:h,fill:"transparent"}),g.tip.join("\n"));
  });
}
