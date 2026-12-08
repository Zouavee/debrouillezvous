/* Couche 0 : l'espace, les étoiles et Mercure, calculés en WebGL sans bibliothèque.
   site.js pilote DBV.cosmos.cible (position de la planète et du Soleil) au fil du défilement. */
(function () {
  'use strict';
  var DBV = window.DBV = window.DBV || {};
  var toile = document.getElementById('cosmos');
  var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // px, py : centre de la planète ; pr : rayon ; sx, sy, sz : Soleil (sz < 0 = derrière la planète)
  var cible = { px: 0.9, py: -0.8, pr: 1.15, sx: 1.8, sy: 0.5, sz: -0.45 };
  var cour = {};
  for (var k in cible) cour[k] = cible[k];
  var etat = DBV.cosmos = { cible: cible, flash: 0, souris: [0, 0], pause: false, actif: false };

  if (!toile) return;
  var gl = null;
  try {
    gl = toile.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
  } catch (e) { gl = null; }
  if (!gl) { document.documentElement.classList.add('sans-webgl'); return; }

  var VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  var FS = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'uniform vec2 uRes;uniform float uT;uniform vec2 uSouris;uniform float uDefile;',
    'uniform vec3 uPla;uniform vec3 uSol;uniform float uRot;uniform float uFlash;uniform float uPx;',
    'float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}',
    'float h13(vec3 q){q=fract(q*.1031);q+=dot(q,q.zyx+31.32);return fract((q.x+q.y)*q.z);}',
    'vec3 h33(vec3 q){q=fract(q*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yxx)*q.zyx);}',
    'float n2(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);return mix(mix(h12(i),h12(i+vec2(1.,0.)),u.x),mix(h12(i+vec2(0.,1.)),h12(i+vec2(1.,1.)),u.x),u.y);}',
    'float n3(vec3 p){vec3 i=floor(p),f=fract(p);vec3 u=f*f*(3.-2.*f);',
    ' return mix(mix(mix(h13(i),h13(i+vec3(1.,0.,0.)),u.x),mix(h13(i+vec3(0.,1.,0.)),h13(i+vec3(1.,1.,0.)),u.x),u.y),',
    '  mix(mix(h13(i+vec3(0.,0.,1.)),h13(i+vec3(1.,0.,1.)),u.x),mix(h13(i+vec3(0.,1.,1.)),h13(i+vec3(1.,1.,1.)),u.x),u.y),u.z);}',
    'float fbm2(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n2(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}',
    'float fbm3(vec3 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n3(p);p=p*2.07+vec3(1.7,9.2,4.1);a*=.5;}return v;}',
    // étoiles : une couche de cellules, une étoile au plus par cellule
    'vec3 etoiles(vec2 uv,float ech,float seuil,float graine){',
    ' vec2 g=uv*ech+graine;vec2 id=floor(g);vec2 f=fract(g);float h=h12(id);',
    ' if(h>seuil)return vec3(0.);',
    ' vec2 o=vec2(h12(id+3.1),h12(id+7.7))*.8+.1;',
    ' float r=length((f-o)/ech)/uPx;float b=h12(id+11.3);',
    ' float sc=.62+.38*sin(uT*(.6+b*2.4)+b*60.);',
    ' float c=exp(-r*r*(1.1-b*.6));float halo=exp(-r*.32)*.07*b;',
    ' vec3 t=mix(vec3(.74,.82,1.),vec3(1.,.9,.78),h12(id+5.5));',
    ' return t*(c*(.3+b*1.2)+halo)*sc;}',
    // cratères : gradient analytique pour éclairer le relief sans relire la texture
    'void crateres(vec3 p,float fr,float prof,inout vec3 g,inout float cr){',
    ' vec3 P=p*fr;vec3 b=floor(P-.5);',
    ' for(int i=0;i<2;i++)for(int j=0;j<2;j++)for(int k=0;k<2;k++){',
    '  vec3 cel=b+vec3(float(i),float(j),float(k));vec3 rnd=h33(cel);',
    '  if(rnd.z>.6)continue;',
    '  vec3 ctr=cel+.5+(rnd-.5)*.5;float rad=.17+.27*h13(cel+9.1);',
    '  vec3 v=P-ctr;float l=length(v);float r=l/rad;',
    '  if(r<1.7){',
    '   float bol=r<1.?2.*r:0.;float e=(r-1.)/.2;float rim=.45*exp(-e*e);',
    '   float dh=(bol-rim*2.*e/.2)*prof;',
    '   g+=dh*(v/max(l,1e-4))/rad*.11;',
    '   cr+=(r<1.?(1.-r*r):0.)*prof;',
    '  }}}',
    'void main(){',
    ' vec2 fc=gl_FragCoord.xy;',
    ' if(uFlash>.001){float bd=floor(fc.y/(uRes.y/40.));float rr=h12(vec2(bd,floor(uT*24.)));fc.x+=(rr-.5)*uFlash*uRes.x*.16*step(.55,rr);}',
    ' vec2 uv=(fc-.5*uRes)/(.5*uRes.y);',
    // nébuleuse froide, très sombre
    ' float nb=fbm2(uv*.85+vec2(uT*.004,0.)+uSouris*.04+vec2(0.,-uDefile*.02));',
    ' float nb2=fbm2(uv*2.4-4.+vec2(0.,-uDefile*.035));',
    ' float bande=exp(-pow(uv.y*.8+uv.x*.38+.15+uDefile*.04,2.)*2.6);',
    ' vec3 col=vec3(.03,.035,.05)*smoothstep(.38,.98,nb)*(.35+bande)+vec3(.018,.026,.022)*smoothstep(.52,1.,nb2)*bande;',
    // étoiles en trois profondeurs
    ' col+=etoiles(uv+uSouris*.008+vec2(0.,-uDefile*.03),60.,.11,0.)*.5;',
    ' col+=etoiles(uv+uSouris*.02+vec2(0.,-uDefile*.075),26.,.09,17.)*.85;',
    ' col+=etoiles(uv+uSouris*.045+vec2(0.,-uDefile*.15),10.,.06,41.)*1.2;',
    // planète
    ' vec2 pc=uv-uPla.xy;float R=uPla.z;float d=length(pc)/R;',
    ' vec2 sp=uSol.xy-uPla.xy;float dPS=length(sp);',
    ' if(d<1.){',
    '  vec3 n=vec3(pc/R,sqrt(max(0.,1.-d*d)));',
    '  float c=cos(uRot),s=sin(uRot);',
    '  vec3 q=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);',
    '  float a=fbm3(q*2.3)*.65+fbm3(q*7.5+3.)*.3;',
    '  vec3 g=vec3(0.);float cr=0.;',
    '  crateres(q,3.2,1.,g,cr);crateres(q,8.5,.6,g,cr);crateres(q,19.,.32,g,cr);',
    '  vec3 gv=vec3(c*g.x-s*g.z,g.y,s*g.x+c*g.z);gv-=n*dot(gv,n);',
    '  vec3 nn=normalize(n-gv);',
    '  vec3 L=normalize(vec3(sp,uSol.z));',
    '  float dif=max(dot(nn,L),0.);float term=smoothstep(-.03,.14,dot(n,L));',
    '  vec3 alb=mix(vec3(.25,.245,.24),vec3(.66,.64,.6),a)*(1.-cr*.18);',
    '  vec3 surf=alb*dif*term*2.3;',
    '  surf+=vec3(.045,.06,.085)*pow(1.-n.z,5.)*.6;',
    '  float m=1.-smoothstep(1.-1.6*uPx/R,1.,d);',
    '  col=mix(col,surf,m);',
    ' }',
    // Soleil, halo, couronne autour du limbe
    ' float hors=smoothstep(1.,1.+2.*uPx/R,d);',
    ' vec2 ds=uv-uSol.xy;float dsl=length(ds);',
    ' float vis=smoothstep(R*.96,R*1.04,dPS);',
    ' vec3 cs=vec3(1.,.93,.82);',
    ' float halo=exp(-dsl*3.2)*.16+exp(-dsl*16.)*.45;',
    ' float coeur=exp(-dsl*dsl*5000.)*3.;',
    ' float trait=exp(-abs(ds.y)*300.)*exp(-abs(ds.x)*1.4)*.5;',
    ' col+=cs*(halo*(.22+.78*vis)+(coeur+trait)*vis)*hors;',
    ' float proche=1.-smoothstep(0.,R*.95,dPS);',
    ' float lim=exp(-max(d-1.,0.)*R*13.)*hors;',
    ' float vers=.5+.5*dot(normalize(pc+1e-5),normalize(sp+1e-5));',
    ' col+=cs*lim*proche*(.22+.95*pow(vers,6.))*.95;',
    ' float bord=1.-smoothstep(0.,.07,abs(dPS-R));',
    ' col+=cs*exp(-dsl*dsl*700.)*bord*2.2*hors;',
    // finition : exposition, vignette, grain
    ' col+=uFlash*vec3(.12,.16,.13);',
    ' col=1.-exp(-col*1.45);',
    ' vec2 vq=gl_FragCoord.xy/uRes-.5;col*=1.-dot(vq,vq)*.95;',
    ' col+=(h12(gl_FragCoord.xy+fract(uT*7.)*91.)-.5)*.022;',
    ' gl_FragColor=vec4(max(col,0.),1.);',
    '}'
  ].join('\n');

  function shader(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      if (window.console) console.warn('cosmos :', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }
  var vs = shader(gl.VERTEX_SHADER, VS), fs = shader(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) { document.documentElement.classList.add('sans-webgl'); return; }
  var prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { document.documentElement.classList.add('sans-webgl'); return; }
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var aLoc = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(aLoc);
  gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);

  var U = {};
  ['uRes', 'uT', 'uSouris', 'uDefile', 'uPla', 'uSol', 'uRot', 'uFlash', 'uPx'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });

  // Résolution adaptative : on vise la fluidité avant la finesse.
  var mobile = window.matchMedia('(max-width: 820px)').matches || (navigator.hardwareConcurrency || 8) <= 4;
  var echelle = mobile ? 0.55 : 0.8;
  var ECH_MIN = 0.32, ECH_MAX = mobile ? 0.7 : 1;
  var lw = 0, lh = 0;
  function dimensionner() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(1, Math.round(window.innerWidth * dpr * echelle));
    var h = Math.max(1, Math.round(window.innerHeight * dpr * echelle));
    if (w !== lw || h !== lh) {
      lw = toile.width = w; lh = toile.height = h;
      gl.viewport(0, 0, w, h);
    }
  }
  window.addEventListener('resize', dimensionner);
  dimensionner();

  var souris = [0, 0], sourisL = [0, 0];
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    souris[0] = (e.clientX / window.innerWidth - 0.5) * 2;
    souris[1] = -(e.clientY / window.innerHeight - 0.5) * 2;
  }, { passive: true });

  var t0 = performance.now(), avant = t0, temps = 0, moyenne = 16, compteur = 0;
  function image(maintenant) {
    requestAnimationFrame(image);
    if (etat.pause || document.hidden) { avant = maintenant; return; }
    var dt = Math.min(0.05, (maintenant - avant) / 1000);
    avant = maintenant;
    temps += dt * (reduit ? 0.25 : 1);

    // qualité adaptative
    moyenne = moyenne * 0.94 + (dt * 1000) * 0.06;
    if (++compteur > 45) {
      compteur = 0;
      if (moyenne > 24 && echelle > ECH_MIN) { echelle = Math.max(ECH_MIN, echelle * 0.85); dimensionner(); }
      else if (moyenne < 15 && echelle < ECH_MAX) { echelle = Math.min(ECH_MAX, echelle * 1.06); dimensionner(); }
    }

    var lissage = 1 - Math.exp(-dt * (reduit ? 6 : 2.4));
    for (var k in cible) cour[k] += (cible[k] - cour[k]) * lissage;
    var ls = 1 - Math.exp(-dt * 3);
    sourisL[0] += (souris[0] - sourisL[0]) * ls;
    sourisL[1] += (souris[1] - sourisL[1]) * ls;
    etat.flash = Math.max(0, etat.flash - dt * 1.6);

    var defile = window.scrollY / Math.max(1, window.innerHeight);
    gl.uniform2f(U.uRes, lw, lh);
    gl.uniform1f(U.uT, temps);
    gl.uniform2f(U.uSouris, reduit ? 0 : sourisL[0], reduit ? 0 : sourisL[1]);
    gl.uniform1f(U.uDefile, defile);
    // état exposé pour lune.js, qui pose les petits détails sur la planète
    etat.pla = [cour.px + (reduit ? 0 : sourisL[0] * 0.03), cour.py + (reduit ? 0 : sourisL[1] * 0.03), cour.pr];
    etat.sol = [cour.sx, cour.sy, cour.sz];
    etat.rot = temps * 0.035 + defile * 0.22;
    gl.uniform3f(U.uPla, etat.pla[0], etat.pla[1], etat.pla[2]);
    gl.uniform3f(U.uSol, cour.sx, cour.sy, cour.sz);
    gl.uniform1f(U.uRot, etat.rot);
    gl.uniform1f(U.uFlash, etat.flash);
    gl.uniform1f(U.uPx, 2 / lh);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  etat.actif = true;
  requestAnimationFrame(image);
})();
