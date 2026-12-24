function special(ctx) {
  const { spec: s, rows, width: w, height: h, svg, el, tip, color, format, legend, hidden } = ctx;
  const axes = "x y xLabel yLabel ";
  const options = {
    pie: "category value innerRadius showValues showLegend currency valueDecimals colors valueFormat centerValue centerLabel",
    histogram: axes + "input showValues showLegend binLayout statistic",
    waterfall: axes + "beginning ending valueFormat",
    heatmap: axes + "value xOrder yOrder colorDomain hideMissingCells showValues missingValues valueFormat",
    leaderboard: "category value sortOrder valueFormat",
    rankedList: "category value sortOrder valueFormat",
    funnel: "category value valueFormat",
    boxPlot: axes + "whiskers yAxisPosition",
    sankey: "stages value colorByColumn",
  };
  function check(ok, detail = "invalid data or options") {
    if (!ok) throw new Error(s.type + ": " + detail);
  }
  check(Object.hasOwn(options, s.type), "unsupported type");
  const allowed = options[s.type].split(" ");
  for (const k of Object.keys(s)) check(k === "type" || allowed.includes(k), "unsupported " + k);
  for (const k of ["showValues", "showLegend", "hideMissingCells"]) {
    if (k in s) check(typeof s[k] === "boolean", "invalid " + k);
  }
  for (const k of ["xLabel", "yLabel"]) if (k in s) check(typeof s[k] === "string", "invalid " + k);
  if ("yAxisPosition" in s) check(["left", "right"].includes(s.yAxisPosition));
  const valid = a => typeof a === "string" && a.trim() && a.length <= 1000;
  const finite = Number.isFinite;
  const key = a => {
    check(valid(a) || finite(a), "invalid category");
    return String(a);
  };
  const unique = a => new Set(a).size === a.length;
  const pct = n => n.toLocaleString(undefined, { style: "percent", maximumFractionDigits: 1 });
  const num = n => n.toLocaleString(undefined, { maximumSignificantDigits: 15 });
  const ink = "var(--text)", grid = "var(--grid)", blue = "var(--chart-1)";
  function label(x, y, value, space, anchor = "middle", fill = "var(--secondary)") {
    const chars = Math.max(1, Math.floor(space / 7));
    const words = Array.from(String(value));
    const display = words.length > chars ? words.slice(0, chars - 1).join("") + "…" : value;
    const text = el("text", { x, y, "text-anchor": anchor, "dominant-baseline": "middle",
      fill, "pointer-events": "none" }, display);
    if (text.getComputedTextLength() > space && space > 0) {
      text.setAttribute("textLength", space);
      text.setAttribute("lengthAdjust", "spacingAndGlyphs");
    }
    return text;
  }
  const rect = (x,y,width,height,fill) => el("rect", {x,y,width,height,fill,rx:2});
  const line = (x1,y1,x2,y2,stroke = grid) => el("line", {x1,y1,x2,y2,stroke});
  const path = (d,fill) => el("path",{d,fill});
  for (const name of ["x","y","category","value"]) {
    if (allowed.includes(name) && !(s.type === "histogram" && name === (s.input === "raw" ? "y" : "x"))) {
      check(valid(s[name]), "missing " + name);
    }
  }
  if (allowed.includes("category")) {
    const items = rows.map(row => ({ name:key(row[s.category]), n:row[s.value] }));
    check(unique(items.map(i => i.name)), "duplicate category");
    check(items.every(({ n }) => (finite(n) && n >= 0) || (s.type === "funnel" && n === null)));
    const max = Math.max(0, ...items.map(i => i.n)) || 1;
    if (s.type === "pie") {
      const ratio = s.innerRadius ?? 54/82;
      if ("currency" in s) check(typeof s.currency === "string" && /^[a-z]{3}$/i.test(s.currency));
      check(finite(ratio) && ratio >= 0 && ratio < 1 && items.length <= 40);
      check(s.valueDecimals === undefined || s.valueDecimals <= 6);
      check(s.centerLabel === undefined || (valid(s.centerLabel) && s.centerValue !== undefined));
      check(s.centerValue === undefined || (ratio && (valid(s.centerValue) || finite(s.centerValue))));
      const total = items.reduce((sum,i) => sum+i.n,0);
      check(total > 0 && finite(total), "positive finite total required");
      items.forEach((i,index) => {
        i.fill = color(i.name,index);
        if (s.showLegend !== false) legend(i.name,i.fill);
      });
      const visible = items.filter(i => !hidden.has(i.name) && i.n);
      const sum = visible.reduce((sum,i) => sum+i.n,0);
      const cx = w/2, cy = (h-(s.showLegend === false ? 0 : 20))/2, r = Math.min(cx,cy)-4;
      let angle = -Math.PI/2;
      const point = (a, radius) => [cx+radius*Math.cos(a),cy+radius*Math.sin(a)];
      for (const i of visible) {
        const share = i.n/sum, end = angle+Math.min(share*Math.PI*2,Math.PI*2-1e-7);
        const arc = "A"+r+","+r+" 0 "+Number(share > .5)+" 1 ";
        const inner = ratio*r;
        const shape = path("M"+point(angle,r)+arc+point(end,r)+"L"+point(end,inner)+
          (inner ? "A"+inner+","+inner+" 0 "+Number(share>.5)+" 0 "+point(angle,inner) : "")+"Z",i.fill);
        shape.setAttribute("stroke","var(--bg)");
        tip(shape, i.name+"\n"+format(i.n)+" · "+pct(share));
        if (s.showValues && share > .06) label(...point((angle+end)/2,(inner+r)/2),format(i.n),r*.7,"middle",ink);
        angle = end;
      }
      if (s.centerValue !== undefined) {
        label(cx,cy-(s.centerLabel ? 8 : 0),s.centerValue,ratio*r*1.7,"middle",ink).style.fontWeight = "600";
        if (s.centerLabel) label(cx,cy+9,s.centerLabel,ratio*r*1.7);
      }
      if (s.showLegend !== false) label(cx,h-9,chartText("Shares reflect visible categories","占比按可见类别计算"),w);
      return;
    }
    if (s.type === "funnel") {
      const step = (h-18)/items.length, center = w*.47, span = w*.19;
      const radius = n => Math.max(1,n/max*span);
      const share = (n,d,change=0) => d && n !== null ? pct(n/d-change) : "—";
      items.forEach(({name,n},i) => {
        const y = 9+step*(i+.5), prev = items[i-1]?.n, a = radius(prev), b = radius(n);
        if (n !== null && prev != null) {
          const ribbon = path("M"+[center-a,y-step]+"h"+2*a+"L"+[center+b,y]+"h"+(-2*b)+"Z",blue);
          ribbon.style.opacity = ".23";
          ribbon.style.pointerEvents = "none";
        }
        if (n !== null) rect(center-b,y-3,2*b,6,blue);
        const value = n === null ? "—" : format(n);
        label(0,y,name,w*.27,"start",ink);
        label(w,y,value,w*.32,"end",ink);
        tip(rect(0,y-step/2,w,step,"transparent"),name+" · "+value+"\nShare of first: "+
          share(n,items[0].n)+"\nChange from previous: "+share(n,prev,1));
      });
      return;
    }
    check(["original","ascending","descending",undefined].includes(s.sortOrder));
    if (s.sortOrder !== "original") items.sort((a,b) => s.sortOrder === "ascending" ? a.n-b.n : b.n-a.n);
    const count = Math.max(3,Math.floor(h/34));
    function draw(size) {
      svg.replaceChildren();
      const height = Math.min(size,items.length)*34;
      svg.setAttribute("viewBox","0 0 "+w+" "+height);
      svg.setAttribute("height",height);
      svg.style.height = height+"px";
      items.slice(0,size).forEach(({name,n},i) => {
        const y = i*34;
        rect(0,y+2,w*n/max,29,blue).style.opacity=".17";
        label(6,y+17,name,w*.6-10,"start",ink);
        label(w-6,y+17,format(n),w*.4-8,"end",ink);
        tip(rect(0,y,w,33,"transparent"),name+" · "+format(n));
      });
    }
    draw(count);
    if (items.length > count) {
      const more = document.createElement("button");
      more.type = "button";
      more.textContent = chartText("Show more","展开更多");
      more.onclick = () => {
        const expand = more.textContent === chartText("Show more","展开更多");
        draw(expand ? items.length : count);
        more.textContent = expand ? chartText("Show less","收起") : chartText("Show more","展开更多");
      };
      svg.after(more);
    }
    return;
  }
  if (s.type === "sankey") {
    const stages = s.stages;
    check(Array.isArray(stages) && stages.length >= 2 && stages.length <= 4 && stages.every(valid));
    check(unique([...stages,s.value]) && (s.colorByColumn === undefined || s.colorByColumn === false));
    const columns = stages.map(() => new Map()), links = new Map(), paths = new Set();
    let total = 0;
    for (const row of rows) {
      const names = stages.map(k => row[k]), id = JSON.stringify(names), n = row[s.value];
      check(names.every(valid) && !paths.has(id) && Number.isSafeInteger(n) && n>0);
      paths.add(id);
      total += n;
      let prev;
      names.forEach((name,i) => {
        const col = columns[i];
        if (!col.has(name)) col.set(name,{name,n:0,left:0,right:0,fill:color(name,col.size)});
        const node = col.get(name);
        node.n += n;
        if (prev) {
          const key = JSON.stringify([i,prev.name,name]);
          if (!links.has(key)) links.set(key,{from:prev,to:node,n:0});
          links.get(key).n += n;
        }
        prev = node;
      });
    }
    const count = Math.max(...columns.map(c => c.size));
    check(Number.isSafeInteger(total) && links.size<=96 && count<=12 && h>=8+28*count);
    const dx = (w-12)/(stages.length-1);
    let scale = (h-24-16*(count-1))/total;
    for (const col of columns) {
      let available = h-24-16*(col.size-1), remaining = total;
      for (const {n} of [...col.values()].sort((a,b) => a.n-b.n)) {
        if (remaining && available/remaining*n >= 12) {
          scale = Math.min(scale,available/remaining);
          break;
        }
        available -= 12;
        remaining -= n;
      }
    }
    columns.forEach((col,i) => {
      let y = (h-16*(col.size-1)-[...col.values()].reduce((a,b)=>a+Math.max(12,b.n*scale),0))/2;
      for (const node of col.values()) {
        node.x = dx*i;
        node.y = y;
        node.size = Math.max(12,node.n*scale);
        y += node.size+16;
      }
    });
    const marks = [];
    let selected;
    function mark(shape,n,name,nodes,opacity) {
      tip(shape,name+"\n"+num(n)+" · "+pct(n/total));
      shape.style.opacity = opacity;
      marks.push({shape,nodes,opacity});
      shape.addEventListener("click",() => {
        selected = selected === nodes ? null : nodes;
        for (const m of marks) m.shape.style.opacity = !selected || m.nodes.some(x => selected.includes(x)) ? m.opacity : .09;
      });
    }
    for (const {from:a,to:b,n} of links.values()) {
      const t = n*scale, mid = (a.x+b.x+12)/2, x = a.x+12, y = a.y+a.right, z = b.y+b.left;
      const ribbon = path("M"+[x,y]+"C"+[mid,y,mid,z,b.x,z]+"v"+t+"C"+[mid,z+t,mid,y+t,x,y+t]+"Z",a.fill);
      mark(ribbon,n,a.name+" → "+b.name,[a,b],.32);
      a.right += t;
      b.left += t;
    }
    columns.forEach((col,i) => {
      for (const node of col.values()) {
        const {x,y,size,fill,name,n} = node;
        mark(rect(x,y,12,size,fill),n,name,[node],1);
        const last = i === columns.length-1;
        label(last ? x-3 : x+15,y+size/2,name,(dx-18)*(i >= columns.length-2 ? .5 : 1),last?"end":"start",ink);
      }
    });
    return;
  }

  const right = s.yAxisPosition === "right";
  const left = right ? 6 : Math.min(65,w*.23), width = w-left-(right?65:6);
  const bottom = h-(s.xLabel ? 42 : 25), top = s.yLabel ? 28 : 16;
  if (s.yLabel) label(left,8,s.yLabel,width,"start");
  if (s.xLabel) label(left+width/2,h-8,s.xLabel,width);
  function axis(values,display=num) {
    let low = Math.min(...values), high = Math.max(...values);
    check(finite(high-low));
    if (low === high) { low -= 1; high += 1; }
    const y = n => bottom-(n-low)/(high-low)*(bottom-top);
    const ticks = Math.max(1,Math.min(4,Math.floor((bottom-top)/32)));
    for (let i=0;i<=ticks;i++) {
      const n = low+(high-low)*i/ticks;
      line(left,y(n),left+width,y(n));
      label(right ? left+width+5 : left-5,y(n),display(n),right?57:left-7,right?"start":"end");
    }
    return y;
  }
  function tick(i,count,name) {
    const step = width/count, x = left+step*(i+.5), stride = Math.ceil(35/step);
    if (!(i%stride)) label(x,bottom+14,name,Math.min(step*stride,2*(w-x),2*x));
    return x;
  }
  if (s.type === "heatmap") {
    check(s.missingValues === undefined || s.missingValues === "gap");
    function order(field,list=[]) {
      check(Array.isArray(list) && unique(list.map(key)));
      return Array.from(new Set([...list.map(key),...rows.map(r=>key(r[field]))]));
    }
    const xs = order(s.x,s.xOrder), ys = order(s.y,s.yOrder);
    check(xs.length*ys.length <= 2000,"grid exceeds 2000 cells");
    const cells = new Map(), values = [];
    for (const row of rows) {
      const id = JSON.stringify([key(row[s.x]),key(row[s.y])]), n = row[s.value];
      check(!cells.has(id) && (n === null || finite(n)));
      cells.set(id,n);
      if (n !== null) values.push(n);
    }
    const [min,max] = s.colorDomain ?? [Math.min(...values),Math.max(...values)];
    if (s.colorDomain !== undefined) check(s.colorDomain.length === 2 && finite(min) && finite(max) && min < max);
    const dx = width/xs.length, dy = (bottom-top)/ys.length;
    xs.forEach((name,i) => tick(i,xs.length,name));
    ys.forEach((name,j) => {
      const y = top+j*dy;
      if (!(j%Math.ceil(14/dy))) label(left-4,y+dy/2,name,left-6,"end");
      xs.forEach((col,i) => {
        const n = cells.get(JSON.stringify([col,name])), x = left+i*dx;
        if (n == null && s.hideMissingCells) return;
        const box = rect(x,y,dx-Math.min(2,dx*.1),dy-Math.min(2,dy*.1),n == null ? grid : blue);
        if (n != null) box.style.opacity = min===max ? .5 : .1+.85*Math.max(0,Math.min(1,(n-min)/(max-min)));
        const value = n == null ? "—" : format(n);
        if (s.showValues && dx>18 && dy>14) label(x+dx/2,y+dy/2,value,dx-3,"middle",ink);
        tip(box,col+" · "+name+"\n"+value);
      });
    });
    return;
  }
  if (s.type === "waterfall") {
    check(finite(s.beginning));
    let sum = s.beginning;
    const bars = [{name:chartText("Start","起点"),a:0,b:sum,fill:blue}];
    for (const row of rows) {
      const n = row[s.y];
      check(finite(n));
      bars.push({name:key(row[s.x]),a:sum,b:sum+n,fill:n<0?"var(--negative)":"var(--positive)"});
      sum += n;
    }
    if (s.ending !== undefined) check(finite(s.ending) && Math.abs(sum-s.ending)<=1e-10*Math.max(1,Math.abs(sum)),"ending does not reconcile");
    bars.push({name:chartText("End","终点"),a:0,b:sum,fill:blue});
    const y = axis([0,...bars.map(b=>b.b)],format), step = width/bars.length;
    bars.forEach(({name,a,b,fill},i) => {
      const x = tick(i,bars.length,name), value = format(i && i<bars.length-1 ? rows[i-1][s.y] : b);
      if (i) line(x-step*.67,y(i===bars.length-1?b:a),x-step*.33,y(i===bars.length-1?b:a));
      tip(rect(x-step*.33,Math.min(y(a),y(b)),step*.66,Math.max(1,Math.abs(y(b)-y(a))),fill),name+" · "+value+"\n"+format(b));
      label(x,Math.min(y(a),y(b))-8,value,step,"middle",ink);
    });
    return;
  }
  if (s.type === "histogram") {
    const bins = [], proportional = s.binLayout === "proportional", stat = s.statistic ?? "count";
    if (s.input === "raw") {
      check(!("y" in s || "statistic" in s || "binLayout" in s));
      const values = rows.map(row=>row[s.x]);
      check(values.every(finite));
      const low = Math.min(...values), high = Math.max(...values);
      const rough = (high-low)/Math.ceil(Math.sqrt(values.length)) || 1;
      const unit = 10**Math.floor(Math.log10(rough));
      const step = [1,2,5,10].map(n=>n*unit).find(n=>n>=rough);
      const start = Math.floor(low/step)*step;
      const count = Math.max(1,Math.ceil((high-start)/step));
      check(finite(step) && count<=200 && start+step>start);
      for (let i=0;i<count;i++) {
        const a = start+i*step,b = start+(i+1)*step;
        bins.push({a,b,name:"["+num(a)+", "+num(b)+(i===count-1?"]":")"),n:0});
      }
      for (const v of values) {
        const index = (v-start)/step;
        const boundary = Math.round(index);
        const position = Math.abs(index-boundary) < 1e-12 ? boundary : Math.floor(index);
        bins[Math.min(count-1,position)].n++;
      }
    } else {
      check(s.input === "binned" && rows.length<=200 && ["count","density","frequency"].includes(stat));
      check([undefined,"equal","proportional"].includes(s.binLayout));
      const {lower,upper,label} = s.x;
      check([lower,upper,label].every(valid) && unique([lower,upper,label,s.y]));
      for (const row of rows) {
        const a = row[lower], b = row[upper], name = row[label], n = row[s.y];
        check(finite(a) && finite(b) && b>a && valid(name) && finite(n) && n>=0);
        if (bins.length) check(a>=bins.at(-1).b);
        bins.push({a,b,name,n});
      }
      check(unique(bins.map(b=>b.name)));
    }
    const total = bins.reduce((sum,b)=>sum+b.n,0), start = bins[0].a, span = bins.at(-1).b-start;
    check(finite(span) && (stat!=="density" || (total>0 && finite(total))));
    for (const bin of bins) {
      const d = bin.b-bin.a, first = bins[0].b-start;
      if (proportional && stat==="count") check(Math.abs(d-first)<=first*1e-10);
      bin.v = stat==="count" ? bin.n : bin.n/d/(stat==="density"?total:1);
    }
    const y = axis([0,...bins.map(b=>b.v)]);
    if (s.showLegend) legend(stat,blue);
    if (hidden.has(stat)) return;
    let edge = -1;
    bins.forEach(({a,b,name,n,v},i) => {
      const size = proportional ? width*(b-a)/span : width/bins.length;
      const x = left+(proportional?width*(a-start)/span:size*i);
      tip(rect(x,y(v),size*.98,Math.max(1,bottom-y(v)),blue),name+"\n"+chartText("Count: ","数量 · ")+num(n)+(stat==="count"?"":"\n"+chartText(stat,stat==="density"?"密度":"占比")+": "+num(v)));
      if (s.showValues && size>15) label(x+size/2,y(v)-8,num(v),size);
      if (x>=edge) {
        label(x,bottom+14,s.input==="raw"?num(a):name,Math.min(75,w-x),"start");
        edge = x+75;
      }
    });
    return;
  }

  const fields = ["minimum","lowerQuartile","median","upperQuartile","maximum"];
  check(![...fields,"spread","lowerWhisker","upperWhisker","outliers","whiskerLabel","sampleCount"].includes(s.x));
  const summary = fields.some(k=>Object.hasOwn(rows[0],k)), rule = s.whiskers ?? "tukey";
  const limits = rule === "minMax" ? [0,100] : rule.percentiles;
  if (summary) check(s.whiskers === undefined);
  if (rule !== "tukey") check(Array.isArray(limits) && limits.length===2 && limits.every(finite) &&
    limits[0]>=0 && limits[0]<=25 && limits[1]>=75 && limits[1]<=100);
  const groups = new Map();
  for (const row of rows) {
    const name = key(row[s.x]);
    if (summary) {
      const values = fields.map(k=>row[k]);
      check(!groups.has(name) && !Object.hasOwn(row,s.y) && values.every((n,i)=>finite(n) && (!i || n>=values[i-1])));
      groups.set(name,values);
    } else {
      check(!fields.some(k=>Object.hasOwn(row,k)) && finite(row[s.y]));
      if (!groups.has(name)) groups.set(name,[]);
      groups.get(name).push(row[s.y]);
    }
  }
  const y = axis([...groups.values()].flat()), half = Math.min(32,width/groups.size*.32);
  [...groups].forEach(([name,values],i) => {
    values.sort((a,b)=>a-b);
    function q(p) {
      const f = p*(values.length-1), a = values[Math.floor(f)], b = values[Math.ceil(f)];
      return a+(b-a)*(f-Math.floor(f));
    }
    const x = tick(i,groups.size,name), l=q(.25), m=q(.5), u=q(.75), fence=(u-l)*1.5;
    const low = summary ? values[0] : Math.min(l,values.find(n=>n>=(limits?q(limits[0]/100):l-fence)));
    const high = summary ? values[4] : Math.max(u,values.findLast(n=>n<=(limits?q(limits[1]/100):u+fence)));
    line(x,y(low),x,y(high),blue);
    for (const v of [low,high]) line(x-half/2,y(v),x+half/2,y(v),blue);
    rect(x-half,y(u),2*half,Math.max(1,y(l)-y(u)),blue).style.opacity=".5";
    line(x-half,y(m),x+half,y(m),ink);
    tip(rect(x-half,y(high)-4,2*half,y(low)-y(high)+8,"transparent"),name+"\n"+
      [chartText("Low","下须"),"Q1",chartText("Median","中位数"),"Q3",chartText("High","上须")].map((k,j)=>k+": "+num([low,l,m,u,high][j])).join("\n"));
    for (const v of values) if (v<low || v>high) tip(el("circle",{cx:x,cy:y(v),r:3,fill:blue}),name+" · "+num(v));
  });
}
