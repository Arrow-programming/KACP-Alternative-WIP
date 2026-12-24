// Canvas adaptation of Isaac Emerald's classic theme. Geometry comes from Spektor.
const palettes = [
  ['#ff414e','#952735','#5b1628','#ff7e84'],
  ['#33f0a4','#248768','#184d48','#91ffcc'],
  ['#40adff','#235eac','#163571','#91daff'],
  ['#c568ff','#683aa6','#3a2168','#e8b4ff'],
  ['#ffb546','#af5833','#66342e','#ffe18f'],
]

function path(ctx, points, fill, stroke, width = 1) {
  ctx.beginPath()
  points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y))
  if (fill) {
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
  }
  if (stroke) {
    ctx.lineWidth = width
    ctx.strokeStyle = stroke
    ctx.stroke()
  }
}

function ellipse(ctx,x,y,rx,ry,color) {
  ctx.beginPath()
  ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2)
  ctx.fillStyle = color
  ctx.fill()
}

function sphere(ctx, [x,y,s], spin, grounded) {
  const r = s * 2
  if (grounded) ellipse(ctx,x+3,y+r*.93,r*1.12,r*.36,'#080e2390')
  const light = ctx.createRadialGradient(x-r*.36,y-r*.46,0,x,y,r)
  light.addColorStop(0,'white')
  light.addColorStop(.45,'#edf5ff')
  light.addColorStop(.84,'#a5bad4')
  light.addColorStop(.96,'#788ba9')
  light.addColorStop(1,'#f5a5ac')
  ellipse(ctx,x,y,r,r,light)
  ellipse(ctx,x-r*.38,y-r*.46,r*.16,r*.085,'white')
  // A faint reflective band follows the server-supplied roll angle.
  if (Math.cos(spin)>0) ellipse(ctx,x,y+r*.86*Math.sin(spin),r*.32*Math.cos(spin),r*.045,'#ffffff60')
}

function sky(ctx) {
  const gradient = ctx.createLinearGradient(0,0,0,600)
  gradient.addColorStop(0,'#09101d')
  gradient.addColorStop(.4,'#1f3151')
  gradient.addColorStop(1,'#101329')
  ctx.fillStyle = gradient
  ctx.fillRect(0,0,1000,600)
  path(ctx,[[0,0],[460,0],[110,350]],'#44608925')
  path(ctx,[[1000,50],[620,240],[1000,480]],'#5990c51a')
  path(ctx,[[0,380],[215,264],[345,600],[0,600]],'#8e9fd617')
  path(ctx,[[225,600],[815,319],[1000,600]],'#5d82ad1c')
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d',{alpha:false})
  const road = []
  function cache(p) {
    if (p.track) {
      for (const [k,row] of p.track.entries()) {
        const [x,y,z,a,w,cx,cy,cz,phase] = row
        const dx = Math.cos(a)*w/2, dz = -Math.sin(a)*w/2
        road[p.offset+k] = { x,y,z,dx,dz,coin: cx == null ? null : [cx,cy,cz,phase] }
      }
    }
    if (p.pickup >= 0) road[p.pickup].coin = null
  }
  function draw(state) {
    const p = state.payload
    ctx.setTransform(canvas.width/1000,0,0,canvas.height/600,0,0)
    sky(ctx)
    const [x,y,z,yaw] = p.camera
    const sn = Math.sin(yaw), cs = Math.cos(yaw), sp = Math.sin(.46), cp = Math.cos(.46)
    const project = (px,py,pz) => {
      const dx = px-x, dz = pz-z, up = py-y-16
      const forward = dx*sn + dz*cs + 15
      const depth = forward*cp-up*sp
      if (depth < 2.5 || depth > 520) return null
      const scale = 420/depth
      return [500+(dx*cs-dz*sn)*scale,270-(forward*sp+up*cp)*scale,scale,depth]
    }
    const items = []
    const [light,dark,side,edge] = palettes[p.palette]
    let previous
    for (let i=Math.max(0,p.index-56);i<Math.min(road.length,p.index+476);i++) {
      const q = road[i]
      const at = (t,h) => project(q.x+t*q.dx,q.y+h,q.z+t*q.dz)
      const l = at(-1,0), r = at(1,0)
      if (l && r && previous) {
        const [a,b] = previous
        const depth = (a[3]+r[3])/2
        if (Math.min(l[0],r[0],a[0],b[0]) < 1002 && Math.max(l[0],r[0],a[0],b[0]) > -2 &&
            Math.min(l[1],r[1],a[1],b[1]) < 602 && Math.max(l[1],r[1],a[1],b[1]) > -40) {
          items.push([depth, () => {
            ctx.globalAlpha = Math.min(1, (520-depth)/130)
            const lower = v => [v[0],v[1]+v[2]*1.35]
            if (l[1]>a[1]) path(ctx,[a,l,lower(l),lower(a)],side)
            if (r[1]<b[1]) path(ctx,[b,r,lower(r),lower(b)],side)
            const paint = Math.floor((i-1)/3)%2 ? dark : light
            path(ctx,[a,b,r,l],paint,paint,.8)
            if (depth<130) {
              path(ctx,[a,l],null,edge,1.5)
              path(ctx,[b,r],null,edge,1.5)
            }
            ctx.globalAlpha = 1
          }])
        }
      }
      previous = l && r ? [l,r] : null
      if (i>=p.nextGate && (i-p.nextGate)%24===0) {
        const center = at(0,3), label = at(0,10)
        if (center && center[3]<315 && label) {
          const arch = Array.from({length:19},(_,j)=>at(.98*(j/9-1),Math.sin(j*Math.PI/18)*5.6))
          if (arch.every(Boolean)) items.push([center[3]-2,()=>{
            path(ctx,arch,edge+'52','#c9eaff',2)
            if (i-p.nextGate>72) return
            ctx.textAlign='center'
            ctx.fillStyle='white'
            ctx.font='bold 20px Segoe UI, sans-serif'
            ctx.fillText(state.score+1+(i-p.nextGate)/24,label[0],label[1])
          }])
        }
      }
      if (q.coin) {
        const [cx,cy,cz,phase] = q.coin
        const coin=project(cx,cy,cz), shadow=project(cx,q.y,cz)
        if (coin && shadow && coin[3] < 355) items.push([shadow[3]-6,()=>{
          const [u,v,s] = coin, h=s*1.48, w=h*(.16+.84*Math.abs(Math.cos(state.tick*.168+phase)))
          ellipse(ctx,shadow[0],shadow[1],h,h*.36,'#24101a55')
          ellipse(ctx,u+1,v+1,w+1,h+1,'#a9650d')
          ellipse(ctx,u,v,w,h,'#ffed87')
          ellipse(ctx,u,v,w*.82,h*.84,'#ffb52c')
          ellipse(ctx,u,v,w*.62,h*.65,'#ffd347')
        }])
      }
    }
    const ball = project(...p.ball)
    if (ball) items.push([p.fall==null ? 0 : ball[3]-1.3,()=>sphere(ctx,ball,p.ball[3],p.fall==null)])
    items.sort((a,b)=>b[0]-a[0]).forEach(([,paint])=>paint())
    if (p.effect) {
      ctx.font='bold 22px Segoe UI, sans-serif'
      ctx.textAlign='center'
      ctx.fillStyle='#fff2a2'
      ctx.fillText(p.effect,500,250)
    }
  }
  return { cache, draw }
}
