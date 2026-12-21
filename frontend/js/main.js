window.MIMG={"trapito": "assets/img/arma-tu-box/producto-trapito.jpg", "zapatitos": "assets/img/arma-tu-box/producto-zapatitos.jpg", "peine": "assets/img/arma-tu-box/producto-peine.jpg", "babero": "assets/img/arma-tu-box/producto-babero.jpg", "manta": "assets/img/arma-tu-box/producto-manta.jpg", "guarda": "assets/img/arma-tu-box/producto-guarda.jpg", "sonajero": "assets/img/arma-tu-box/producto-sonajero.jpg", "mordillo": "assets/img/arma-tu-box/producto-mordillo.jpg", "porta": "assets/img/arma-tu-box/producto-porta.jpg"};

// Métricas de uso anónimas (sin cookies): ver /admin
window.track=function(tipo,ref){
  try{fetch('/api/eventos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tipo:tipo,ref:ref||''}),keepalive:true}).catch(function(){});}catch(e){}
};
track('visita',location.pathname);

// De dónde llegó la visita (para "De dónde vienen las ventas" en el admin): utm_source/utm_campaign del link
// (ej. ?utm_source=instagram&utm_campaign=dia-del-padre) o el sitio de referencia (google, instagram…). Dura 30 días
(function(){
  var KEY='manolito-origen';
  try{
    var p=new URLSearchParams(location.search), o=null;
    if(p.get('utm_source')) o={fuente:p.get('utm_source'),campana:p.get('utm_campaign')||undefined};
    else if(document.referrer){
      var h=new URL(document.referrer).hostname.replace(/^(www|l|m|lm)\./,'');
      if(h&&h!==location.hostname&&!/manolitouy\.com$/.test(h)) o={fuente:h.split('.')[0]};
    }
    if(o){o.t=Date.now();localStorage.setItem(KEY,JSON.stringify(o));}
  }catch(e){}
  window.origenVisita=function(){
    try{var o=JSON.parse(localStorage.getItem(KEY));if(o&&Date.now()-o.t<30*864e5)return {fuente:o.fuente,campana:o.campana};}catch(e){}
    return {fuente:'directo'};
  };
})();
document.addEventListener('click',function(e){if(e.target.closest('a[href*="instagram.com"]'))track('instagram',location.pathname);});

// Menú del celular (☰)
(function(){
  var b=document.querySelector('.menu-btn'), h=document.querySelector('header'); if(!b) return;
  function abrir(si){h.classList.toggle('menu-open',si);b.setAttribute('aria-expanded',si);b.setAttribute('aria-label',si?'Cerrar menú':'Abrir menú');}
  b.addEventListener('click',function(){abrir(!h.classList.contains('menu-open'));});
  document.querySelectorAll('.nav-links a').forEach(function(a){a.addEventListener('click',function(){abrir(false);});});
  document.addEventListener('click',function(e){if(!h.contains(e.target))abrir(false);});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')abrir(false);});
})();

// Modelo de portachupete ("Silicona N° 4 — detalle"): el número es interno (admin); el cliente ve el material y la foto
// Precio con el anterior tachado en gris cuando hay promo (precio anterior mayor que el actual). Solo números: va como HTML
window.precioHTML=function(actual,anterior){return (anterior>actual?'<s class="precio-antes">$'+Number(anterior)+'</s> ':'')+'$'+Number(actual);};
window.fotoModelo=function(m){var r=/^(Silicona|Madera) N° (\d+)/.exec(m||'');return r?'assets/img/portachupetes/modelos/'+r[1].toLowerCase()+'-'+r[2]+'.jpg':'';};
window.modeloPublico=function(m){return String(m||'').replace(/ N° \d+/,'');};

// Selector de modelo de portachupete: botones Silicona / Madera; cada uno abre una ventana con sus fotos.
// Se toca una y "OK" la deja elegida ("Silicona N° 4")
window.elegirPorta=function(cont,actual,alElegir){
  var N={Silicona:19,Madera:9};
  cont.innerHTML='<div class="bm-colors"></div><p class="porta-sel"></p>';
  var sel=cont.querySelector('.porta-sel');
  function mostrar(){
    [].forEach.call(cont.querySelectorAll('.chip'),function(b){b.classList.toggle('sel',!!actual&&actual.indexOf(b.textContent+' ')===0);});
    sel.innerHTML=actual?'<img alt="Modelo elegido" src="'+fotoModelo(actual)+'"> Elegiste un modelo de '+modeloPublico(actual).toLowerCase()+' ✓':''; sel.hidden=!actual;
  }
  Object.keys(N).forEach(function(m){
    var b=document.createElement('button'); b.type='button'; b.className='chip'; b.textContent=m;
    b.addEventListener('click',function(){abrir(m);});
    cont.firstChild.appendChild(b);
  });
  function abrir(mat){
    var d=document.createElement('dialog'), elegido=actual&&actual.indexOf(mat+' ')===0?actual:'';
    d.className='aviso porta-pick';
    d.innerHTML='<h3>Portachupete de '+mat.toLowerCase()+'</h3><p>Tocá el modelo que más te guste.</p><div class="bab-grid porta-grid"></div>'+
      '<div class="porta-pick-btns"><button type="button" class="btn btn-outline">Cancelar</button><button type="button" class="btn btn-green btn-add">OK</button></div>';
    var g=d.querySelector('.porta-grid'), ok=d.querySelector('.btn-add');
    function pintar(){
      g.innerHTML='';
      for(var n=1;n<=N[mat];n++){(function(n){
        var v=mat+' N° '+n, b=document.createElement('button'); b.type='button'; b.className='pm-img'+(v===elegido?' sel':'');
        b.setAttribute('aria-label','Modelo '+n);
        b.innerHTML='<img alt="Portachupete de '+mat.toLowerCase()+', modelo '+n+'" loading="lazy" src="assets/img/portachupetes/modelos/'+mat.toLowerCase()+'-'+n+'.jpg">'+(v===elegido?'<span class="pm-tag">✓</span>':'');
        b.addEventListener('click',function(){elegido=v;pintar();});
        g.appendChild(b);
      })(n);}
      ok.classList.toggle('listo',!!elegido);
    }
    d.querySelector('.btn-outline').onclick=function(){d.close();};
    ok.onclick=function(){if(!elegido){Carrito.aviso(['Tocá un modelo para elegirlo']);return;} actual=elegido; alElegir(actual); mostrar(); d.close();};
    d.addEventListener('close',function(){d.remove();});
    document.body.appendChild(d); pintar(); d.showModal();
  }
  mostrar();
};

// Ícono de cuenta del header: lleva a ingresar, o al panel / la cuenta si ya hay sesión
(function(){
  var a=document.querySelector('[data-cuenta]'); if(!a) return;
  if(!/login\.html$/.test(location.pathname)) a.href='login.html?volver='+encodeURIComponent(location.pathname+location.hash);
  fetch('/api/auth/yo').then(function(r){return r.json();}).then(function(d){
    var u=d.usuario; if(!u) return;
    var t=u.rol==='admin'?'Panel de admin':'Hola, '+u.nombre.split(' ')[0];
    a.title=t; a.setAttribute('aria-label',t); a.classList.add('on'); // con sesión: ícono relleno
    if(u.rol==='admin') a.href='admin/';
    else if(!/login\.html$/.test(location.pathname)) a.href='login.html';
  }).catch(function(){});
})();

// Galerías: genera las imágenes numeradas a partir de data-img="ruta-{n}.jpg" y data-count
document.querySelectorAll('[data-img]').forEach(function(g){
  for(var n=1;n<=+g.dataset.count;n++){
    var d=document.createElement('div'), im=document.createElement('img');
    d.className=g.dataset.item; im.loading='lazy';
    im.src=g.dataset.img.replace('{n}',n); im.alt=g.dataset.alt.replace('{n}',n);
    d.appendChild(im); g.appendChild(d);
  }
});

// Sliders de a una foto (portachupetes): flechas, puntitos y vuelta al inicio al llegar al final
document.querySelectorAll('.porta-slider').forEach(function(s){
  var track=s.querySelector('.porta-track'), n=track.children.length, dots=s.querySelector('.porta-dots');
  if(n<2){s.classList.add('single');return;}
  function cur(){return Math.round(track.scrollLeft/track.clientWidth);}
  function go(i){track.scrollTo({left:((i+n)%n)*track.clientWidth,behavior:'smooth'});}
  for(var i=0;i<n;i++){
    var b=document.createElement('button'); b.type='button'; b.setAttribute('aria-label','Ver foto '+(i+1));
    b.addEventListener('click',go.bind(null,i)); dots.appendChild(b);
  }
  function upd(){var c=cur();[].forEach.call(dots.children,function(b,j){b.classList.toggle('on',j===c);});}
  track.addEventListener('scroll',upd); upd();
  s.querySelector('.arrow-left').addEventListener('click',function(){go(cur()-1);});
  s.querySelector('.arrow-right').addEventListener('click',function(){go(cur()+1);});
});


(function(){
  var S='fill="none" stroke="#C97D8D" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
  function ico(p){return '<svg width="22" height="22" viewBox="0 0 24 24" '+S+'>'+p+'</svg>';}
  var P={
    babero:{i:ico('<path d="M5 4c1 4 3 6 7 6s6-2 7-6"/><path d="M5 4l-1 9a8 8 0 0 0 16 0l-1-9"/>'),d:'Babero de muselina de algodón, suave e hipoalergénico, con broche ajustable.'},
    porta:{i:ico('<circle cx="12" cy="5" r="2.5"/><path d="M12 7.5V10"/><circle cx="7" cy="14" r="2"/><circle cx="12" cy="16" r="2"/><circle cx="17" cy="14" r="2"/>'),d:'Con el nombre de tu bebé, en silicona libre de BPA o madera natural.'},
    zapatitos:{i:ico('<path d="M4 6h7v6l7 2a2 2 0 0 1 2 2v2H4z"/><path d="M4 12h7"/>'),d:'Zapatitos tejidos, suaves y abrigados para los primeros días.',n:'<span class="bm-note">Colores disponibles: rosa, celeste y beige.</span>'},
    sonajero:{i:ico('<circle cx="12" cy="8" r="4.5"/><path d="M12 12.5V16"/><circle cx="12" cy="19" r="2.5"/>'),d:'Sonajero de tela suave y seguro, ideal para estimular y calmar al bebé.'},
    trapito:{i:ico('<path d="M12 21s-7-4.35-9.5-8.5C.5 8.5 3 5 6.5 5c2 0 3.5 1 5.5 3 2-2 3.5-3 5.5-3C21 5 23.5 8.5 21.5 12.5 19 16.65 12 21 12 21z"/>'),d:'Trapito de apego de muselina, suave y abrazable, su compañero para dormir.',n:'<span class="bm-note">Colores disponibles: rosa, celeste y beige.</span>'},
    estuche:{i:ico('<circle cx="12" cy="13" r="7"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="6.5" r="2.5"/>'),d:'Estuche de silicona libre de BPA, suave para guardar y llevar el chupete siempre limpio.',n:'<span class="bm-note">Colores disponibles: rosa, celeste y beige.</span>'},
    mordillo:{i:ico('<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>'),d:'Mordillo de silicona y madera natural, seguro y libre de BPA para aliviar las encías.',n:'<span class="bm-note">Colores disponibles: rosa, celeste y beige.</span>'},
    manta:{i:ico('<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M4 14h16"/>'),d:'Manta de muselina de algodón, liviana y suave. Para múltiples usos.',n:'<span class="bm-note">Colores disponibles: rosa, celeste, beige y estampada.</span>'},
    cepillo:{i:ico('<rect x="6" y="3" width="6" height="12" rx="3"/><path d="M9 15v6"/><path d="M16 4v17M14 5h4M14 9h4M14 13h4"/>'),d:'Set de cepillo de cerdas suaves y peine de bamboo para cuidar el pelito del bebé.'},
    sonPel:{i:ico('<circle cx="12" cy="7" r="4"/><path d="M12 11v4"/><rect x="9" y="15" width="6" height="6" rx="3"/>'),d:'Sonajero de peluche suave, con sonido delicado para estimular al bebé.'},
    peluche:{i:ico('<path d="M8 9c-1-4 0-6 2-6s2 3 1 6"/><path d="M13 9c-1-3 0-6 2-6s2 3 1 6"/><circle cx="12" cy="13" r="4"/><path d="M8 21l1-4h6l1 4"/>'),d:'Conejo de peluche suave y seguro, el compañero ideal para abrazar.'},
    muneco:{i:ico('<path d="M8 9c-1-4 0-6 2-6s2 3 1 6"/><path d="M13 9c-1-3 0-6 2-6s2 3 1 6"/><circle cx="12" cy="13" r="4"/><path d="M8 21l1-4h6l1 4"/>'),d:'Muñeco o trapito de apego, tu elección. Suave y seguro para abrazar.'}
  };
  var IM=window.MIMG||{};
  P.trapito.img=IM.trapito; P.zapatitos.img=IM.zapatitos; P.cepillo.img=IM.peine; P.babero.img=IM.babero; P.manta.img=IM.manta; P.estuche.img=IM.guarda; P.sonajero.img=IM.sonajero; P.mordillo.img=IM.mordillo; P.porta.img=IM.porta;
  function pick(t){
    t=t.toLowerCase();
    if(t.indexOf('manta')>-1)return P.manta;
    if(t.indexOf('cepillo')>-1||t.indexOf('peine')>-1)return P.cepillo;
    if(t.indexOf('sonajero de peluche')>-1)return P.sonPel;
    if(t.indexOf('peluche')>-1)return P.peluche;
    if(t.indexOf('estuche')>-1)return P.estuche;
    if(t.indexOf('mordillo')>-1)return P.mordillo;
    if(t.indexOf('babero')>-1)return P.babero;
    if(t.indexOf('portachupete')>-1)return P.porta;
    if(t.indexOf('zapatito')>-1)return P.zapatitos;
    if(t.indexOf('sonajero')>-1)return P.sonajero;
    if(t.indexOf('mu\u00f1eco')>-1)return P.muneco;
    return P.trapito;
  }
  var ov=document.getElementById('boxModal');
  if(!ov) return; // solo en la página de inicio

  // Precios y boxes activas desde el admin; si la API no responde quedan los del HTML
  fetch('/api/boxes').then(function(r){return r.ok?r.json():[];}).then(function(list){
    if(!list.length) return;
    var m={}; list.forEach(function(b){m[b.nombre]=b;});
    document.querySelectorAll('.box-card').forEach(function(card){
      var b=m[card.querySelector('h3').textContent.trim()];
      if(!b){card.style.display='none';return;}
      card.querySelector('.box-price').innerHTML=b.agotada?'Sin stock':precioHTML(b.precio,b.precioAnterior);
      card.dataset.boxId=b.id;
      card.classList.toggle('agotada',b.agotada);
      // Colores sin stock (a algún producto de la box le falta ese color): tachados y no se pueden elegir
      card.querySelectorAll('button.bc').forEach(function(bc){
        var sin=(b.coloresSinStock||[]).indexOf(bc.title)>=0;
        bc.classList.toggle('sin',sin); bc.disabled=sin;
        bc.setAttribute('aria-label',(sin?'Sin stock en ':'Elegir color ')+bc.title.toLowerCase());
        if(sin) bc.classList.remove('on');
      });
    });
    // Datos para Google (resultados con precio y stock), con los precios del admin
    var abs=function(u){return 'https://manolitouy.com/'+String(u||'').replace(/^\//,'').replace(/\?.*$/,'');};
    var ld=document.createElement('script'); ld.type='application/ld+json';
    ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'ItemList',itemListElement:list.map(function(b,i){
      return {'@type':'ListItem',position:i+1,item:{'@type':'Product',name:b.nombre,image:abs(b.foto),
        description:'Box de regalo para bebé. Trae: '+b.items.join(', ')+'.',brand:{'@type':'Brand',name:'Manolito'},
        offers:{'@type':'Offer',price:b.precio,priceCurrency:'UYU',url:'https://manolitouy.com/#boxes',
          availability:'https://schema.org/'+(b.agotada?'OutOfStock':'InStock')}}};
    })});
    document.head.appendChild(ld);
  }).catch(function(){});
  var actual=null, colorSel='', portaSel='';
  function faltanBox(){
    var f=[];
    if(!document.getElementById('bmColorWrap').hidden&&!colorSel) f.push('El color de la box');
    if(!document.getElementById('bmPortaWrap').hidden&&!portaSel) f.push('El modelo del portachupete');
    if(!document.getElementById('bmNameWrap').hidden&&!document.getElementById('bmName').value.trim()) f.push('El nombre del bebé para el portachupete');
    return f;
  }
  function marcarListo(){var b=document.getElementById('bmAdd'); b.classList.toggle('listo',!b.disabled&&!faltanBox().length);}
  function open(card){
    actual=card;
    var img=card.querySelector('.box-photo img.cur')||card.querySelector('.box-photo img');
    document.getElementById('bmImg').src=img?img.src:'';
    var t=card.querySelector('h3').textContent;
    document.getElementById('bmImg').alt=t;
    document.getElementById('bmTitle').textContent=t;
    track('box_ver',t);
    document.getElementById('bmPrice').innerHTML=card.querySelector('.box-price').innerHTML;
    var box=document.getElementById('bmItems'); box.innerHTML='';
    card.querySelectorAll('.box-items li').forEach(function(li){
      var n=li.textContent, p=pick(n), d=document.createElement('div');
      d.className='bm-item';
      d.innerHTML=(p.img?'<div class="bm-ico ph"><img alt="" src="'+p.img+'"></div>':'<div class="bm-ico">'+p.i+'</div>')+'<div><h4></h4><p>'+p.d+'</p>'+(p.n||'')+'</div>';
      d.querySelector('h4').textContent=n;
      var lk=d.querySelector('.bm-link'); if(lk) lk.addEventListener('click',close);
      box.appendChild(d);
    });
    // Sin id no hay backend: solo queda consultar por Instagram
    document.getElementById('bmBuy').hidden=!card.dataset.boxId;
    document.getElementById('bmNameWrap').hidden=!/portachupete/i.test(card.querySelector('.box-items').textContent);
    document.getElementById('bmName').value='';
    // Colores: los cuadraditos de la tarjeta; queda elegido el que se estaba mirando (si es uno solo)
    var cs=document.getElementById('bmColors'), vistos=[], on=card.querySelectorAll('button.bc.on');
    colorSel=on.length===1?on[0].title:''; cs.innerHTML='';
    card.querySelectorAll('button.bc').forEach(function(b){
      if(vistos.indexOf(b.title)>=0) return; vistos.push(b.title);
      if(b.disabled&&colorSel===b.title) colorSel='';
      var c=document.createElement('button'); c.type='button'; c.className='chip'+(b.title===colorSel?' sel':'')+(b.disabled?' sin':'');
      if(b.disabled){c.disabled=true;c.title='Sin stock por ahora';}
      c.innerHTML='<i style="background:'+b.style.background+'"></i>'; c.appendChild(document.createTextNode(b.title));
      c.addEventListener('click',function(){colorSel=b.title;[].forEach.call(cs.children,function(x){x.classList.toggle('sel',x===c);});marcarListo();});
      cs.appendChild(c);
    });
    document.getElementById('bmColorWrap').hidden=!vistos.length;
    portaSel=''; elegirPorta(document.getElementById('bmPorta'),'',function(v){portaSel=v;marcarListo();});
    document.getElementById('bmPortaWrap').hidden=!/portachupete/i.test(card.querySelector('.box-items').textContent);
    var agotada=card.classList.contains('agotada'), add=document.getElementById('bmAdd');
    add.disabled=agotada; add.textContent=agotada?'Sin stock por ahora':'Agregar al carrito';
    document.getElementById('bmNameWrap').hidden=document.getElementById('bmNameWrap').hidden||agotada;
    document.getElementById('bmColorWrap').hidden=document.getElementById('bmColorWrap').hidden||agotada;
    document.getElementById('bmPortaWrap').hidden=document.getElementById('bmPortaWrap').hidden||agotada;
    marcarListo();
    ov.classList.add('open'); ov.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden';
  }
  function close(){ov.classList.remove('open');ov.setAttribute('aria-hidden','true');document.body.style.overflow='';}
  document.querySelectorAll('.box-card').forEach(function(card){
    var hint=document.createElement('div'); hint.className='box-hint'; hint.textContent='Ver qué trae';
    var cta=card.querySelector('.box-cta'); if(cta) cta.parentNode.insertBefore(hint,cta);
    card.addEventListener('click',function(){ open(card); }); // "Comprar" también abre la ventana
  });
  document.getElementById('bmClose').addEventListener('click',close);
  document.getElementById('bmName').addEventListener('input',marcarListo);
  document.getElementById('bmAdd').addEventListener('click',function(){
    var nombre=document.getElementById('bmName').value.trim(), faltan=faltanBox();
    if(faltan.length){ Carrito.aviso(faltan); return; }
    Carrito.agregar({tipo:'box',id:actual.dataset.boxId,color:colorSel||undefined,modelo:portaSel||undefined,nombreBebe:nombre||undefined});
    close(); Carrito.abrir(); track('carrito_agregar',actual.dataset.boxId);
  });
  ov.addEventListener('click',function(e){if(e.target===ov)close();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!document.querySelector('dialog[open]'))close();});
})();

// Mini box: carrete de fotos; al tocar un color se muestra la foto de ese color
(function(){
  document.querySelectorAll('.box-photo.bs').forEach(function(ph){
    var card=ph.closest('.box-card'), track=ph.querySelector('.bs-track'), imgs=[].slice.call(track.children);
    var sw=[].slice.call(card.querySelectorAll('button.bc')), dots=ph.querySelector('.bs-dots'), cur=-1;
    // Una sola foto para todos los colores (ej. Bienvenida y especial Manolito): el color se elige igual, sin cambiar la foto
    if(imgs.length<2){
      sw.forEach(function(b){ b.addEventListener('click',function(e){e.stopPropagation();sw.forEach(function(x){x.classList.toggle('on',x===b);});}); });
      return;
    }
    imgs.forEach(function(){dots.appendChild(document.createElement('i'));});
    function go(i){ i=Math.max(0,Math.min(imgs.length-1,i)); track.scrollTo({left:i*track.clientWidth,behavior:'smooth'}); }
    function mark(i){
      if(i===cur) return; cur=i;
      [].forEach.call(dots.children,function(d,k){d.classList.toggle('on',k===i);});
      sw.forEach(function(b,k){b.classList.toggle('on',(b.dataset.slide!==undefined?+b.dataset.slide:k)===i);});
      imgs.forEach(function(im,k){im.classList.toggle('cur',k===i);});
    }
    track.addEventListener('scroll',function(){ mark(Math.round(track.scrollLeft/(track.clientWidth||1))); },{passive:true});
    sw.forEach(function(b,k){ b.addEventListener('click',function(e){e.stopPropagation();go(b.dataset.slide!==undefined?+b.dataset.slide:k);}); });
    ph.querySelector('.bs-prev').addEventListener('click',function(e){e.stopPropagation();go(cur-1);});
    ph.querySelector('.bs-next').addEventListener('click',function(e){e.stopPropagation();go(cur+1);});
    mark(0);
  });
})();

// Preguntas frecuentes como datos estructurados (FAQPage), a partir de la sección #faq
(function(){
  var qs=document.querySelectorAll('#faq .faq-item'); if(!qs.length) return;
  var ld=document.createElement('script'); ld.type='application/ld+json';
  ld.textContent=JSON.stringify({'@context':'https://schema.org','@type':'FAQPage',mainEntity:[].map.call(qs,function(d){
    return {'@type':'Question',name:d.querySelector('summary').textContent.replace('+','').trim(),
      acceptedAnswer:{'@type':'Answer',text:d.querySelector('.faq-a').textContent.trim()}};
  })});
  document.head.appendChild(ld);
})();

// Aviso de fiestas (solo en el inicio): los pedidos de ahora ya no llegan para Navidad. Se ve una vez por navegador (al cerrarlo no vuelve)
// y se apaga solo después del 25/12 (hora de Uruguay). Para sacarlo antes: borrar este bloque.
(function(){
  var KEY='manolito-aviso-navidad-2026';
  var hoy=new Date().toLocaleDateString('en-CA',{timeZone:'America/Montevideo'});
  if(!/^\/(index\.html)?$/.test(location.pathname)) return; // solo en el inicio
  if(hoy>'2026-12-25'||!window.HTMLDialogElement) return;
  try{if(localStorage.getItem(KEY))return;}catch(e){}
  var d=document.createElement('dialog'); d.className='aviso-navidad'; d.setAttribute('aria-labelledby','avisoNavTit');
  d.innerHTML=
    '<button type="button" class="an-cerrar" aria-label="Cerrar aviso">&times;</button>'+
    '<div class="an-dibujo" aria-hidden="true"><svg viewBox="0 0 220 120" width="220" height="120">'+
      '<g fill="#F0C46A"><circle cx="30" cy="28" r="3"/><circle cx="190" cy="22" r="2.5"/><circle cx="176" cy="96" r="2"/><circle cx="44" cy="92" r="2"/></g>'+
      '<path d="M88 104 L110 22 L132 104 Z" fill="#B8CDAC"/><path d="M95 78 L110 40 L125 78 Z" fill="#9FBD92"/>'+
      '<rect x="105" y="104" width="10" height="10" rx="2" fill="#C9A27E"/>'+
      '<path d="M110 12 l3 7 7 .6-5.4 4.6 1.7 7-6.3-3.8-6.3 3.8 1.7-7-5.4-4.6 7-.6z" fill="#F0C46A"/>'+
      '<g fill="#C97D8D"><circle cx="104" cy="62" r="3.2"/><circle cx="118" cy="82" r="3.2"/><circle cx="100" cy="92" r="3.2"/></g><circle cx="116" cy="52" r="2.6" fill="#A9C2DE"/>'+
      '<rect x="140" y="76" width="40" height="34" rx="5" fill="#EAB3BE"/><rect x="156" y="76" width="8" height="34" fill="#C97D8D"/>'+
      '<path d="M160 76c-10-12-22-6-12 0M160 76c10-12 22-6 12 0" fill="none" stroke="#C97D8D" stroke-width="4" stroke-linecap="round"/>'+
      '<rect x="44" y="84" width="30" height="26" rx="4" fill="#A9C2DE"/><rect x="56" y="84" width="6" height="26" fill="#FFFBF3"/>'+
    '</svg></div>'+
    '<div class="an-texto"><h2 id="avisoNavTit">Un aviso para las fiestas</h2>'+
    '<p>Los pedidos que hagas a partir de ahora <b>ya no llegan antes de Navidad</b>. 🎄</p>'+
    '<p>Igual los preparamos con el mismo cariño de siempre, para que lleguen después de las fiestas.</p>'+
    '<button type="button" class="btn btn-green an-ok" autofocus>Entendido</button></div>';
  document.body.appendChild(d);
  function cerrar(){try{localStorage.setItem(KEY,'1');}catch(e){} d.close();}
  d.querySelector('.an-ok').addEventListener('click',cerrar);
  d.querySelector('.an-cerrar').addEventListener('click',cerrar);
  d.addEventListener('click',function(e){if(e.target===d)cerrar();}); // tocando afuera
  d.addEventListener('cancel',function(){try{localStorage.setItem(KEY,'1');}catch(e){}}); // tecla Esc
  setTimeout(function(){d.showModal();},600);
})();
