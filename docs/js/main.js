/* global d3 */
import { COLOR, fmt, selector, tablaDatos, anotar, reducirMovimiento, duracion } from './utils.js';
import { crearLineas } from './lineas.js';
import { crearMapa, IPC } from './mapa.js';
import { crearPuntos } from './puntos.js';
import { crearGrupos } from './grupos.js';
import { crearBrecha } from './brecha.js';
import { crearEspagueti } from './espagueti.js';
import { crearGofre } from './gofre.js';

const sel = id => document.getElementById(id);
// el codigo INE lleva ceros a la izquierda, no puede pasar por autoType
const conCod = d => { const cod = d.cod; return { ...d3.autoType(d), cod }; };

const [indices, municipios, serie, geo, provincias, poblacion, oferta, social, esfuerzo, padres, motivos] = await Promise.all([
  d3.csv('data/indices.csv', d3.autoType),
  d3.csv('data/municipios.csv', conCod),
  d3.csv('data/serie_alquiler.csv', conCod),
  d3.json('data/municipios.geojson'),
  d3.json('data/provincias.geojson'),
  d3.csv('data/poblacion_provincias.csv', d3.autoType),
  d3.csv('data/hogares_viviendas.csv', d3.autoType),
  d3.csv('data/vivienda_social.csv', d3.autoType),
  d3.csv('data/esfuerzo.csv', d3.autoType),
  d3.csv('data/jovenes_con_padres.csv', d3.autoType),
  d3.csv('data/motivos.csv', d3.autoType)
]);

// sf guarda los anillos al reves de lo que espera d3 (RFC 7946)
function rebobinar(fc) {
  fc.features.forEach(f => {
    const g = f.geometry;
    const polis = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    polis.forEach(p => {
      if (d3.geoArea({ type: 'Polygon', coordinates: p }) > 2 * Math.PI) p.forEach(anillo => anillo.reverse());
    });
  });
  return fc;
}
rebobinar(geo);
rebobinar(provincias);

const ultimoIndice = s => indices.filter(d => d.serie === s).at(-1);

const escenas = {
  // portada
  s0() {
    const compra = ultimoIndice('Comprar vivienda').indice, sueldo = ultimoIndice('Sueldo por trabajador').indice;
    d3.select(sel('cifra-portada')).transition().duration(duracion(2200)).ease(d3.easeCubicOut)
      .textTween(() => t => fmt.eur(Math.round((100000 + t * (compra - 100) * 1000) / 1000) * 1000));
    d3.select(sel('cifra-sueldo')).transition().duration(duracion(2200)).ease(d3.easeCubicOut)
      .textTween(() => t => `${fmt.num(100 + t * (sueldo - 100))} €`);
    sel('cifra-cierre').textContent = fmt.eur(Math.round(compra) * 1000);
    return { redibujar() {} };
  },

  s1() {
    tablaDatos(sel('t-indices'), indices, [
      { titulo: 'Serie', campo: 'serie' }, { titulo: 'Año', campo: 'anio' },
      { titulo: 'Índice (2015 = 100)', campo: 'indice', formato: d => d3.format('.1f')(d) }
    ]);
    const compra = ultimoIndice('Comprar vivienda'), sueldo = ultimoIndice('Sueldo por trabajador');
    return crearLineas(sel('g-indices'), indices, {
      series: [
        { serie: 'Comprar vivienda', color: COLOR.viv, grosor: 3.5 },
        { serie: 'Alquilar vivienda', color: COLOR.viv2, grosor: 3 },
        { serie: 'Inflación', color: COLOR.gris, grosor: 2 },
        { serie: 'Sueldo por trabajador', color: COLOR.renta, grosor: 3.5 }
      ],
      anotacion: ({ g, x, y }) => {
        anotar(g, {
          texto: `${Math.round(compra.indice - sueldo.indice)} puntos de diferencia entre lo que cuesta comprar y lo que se cobra`,
          x: x(2016.3), y: y(165), ancho: 230,
          desde: [x(2019.8), y(163)], hasta: [x(2024.75), y(152)], curva: -0.25
        });
      }
    });
  },

  s2() {
    const conDato = municipios.filter(d => d.sube != null).sort((a, b) => b.poblacion - a.poblacion);
    tablaDatos(sel('t-mapa'), conDato, [
      { titulo: 'Municipio', campo: 'nombre' }, { titulo: 'Provincia', campo: 'provincia' },
      { titulo: 'Subida 2015–2024', campo: 'sube', formato: d => `${fmt.signo(d, 1)} %` },
      { titulo: '€/m² 2024', campo: 'alq_m2_2024', formato: fmt.eur2 },
      { titulo: 'Alquiler mediano 2024', campo: 'alq_mes', formato: fmt.eur },
      { titulo: 'Población 2025', campo: 'poblacion', formato: fmt.num }
    ]);
    return crearMapa(sel('g-mapa'), {
      geo, provincias, municipios, serie,
      buscador: sel('buscar-mapa'), ficha: sel('ficha-mapa'), lista: sel('lista-municipios')
    });
  },

  s3() {
    const nombre = p => p.replace('Valencia/Valéncia', 'Valencia').replace('Balears, Illes', 'Baleares')
      .replace('Alicante/Alacant', 'Alicante').replace('Palmas, Las', 'Las Palmas')
      .replace('Santa Cruz de Tenerife', 'S. C. de Tenerife').replace('Castellón/Castelló', 'Castellón');
    const top = poblacion.slice(0, 15).map(d => ({
      ...d, etiqueta: nombre(d.provincia), valor: d.gana, destacado: ['Madrid', 'Barcelona'].includes(d.provincia)
    }));
    tablaDatos(sel('t-poblacion'), poblacion, [
      { titulo: 'Provincia', campo: 'provincia' },
      { titulo: 'Población 2015', campo: 'p2015', formato: fmt.num }, { titulo: 'Población 2025', campo: 'p2025', formato: fmt.num },
      { titulo: 'Diferencia', campo: 'gana', formato: d => fmt.signo(d) },
      { titulo: '% del crecimiento total', campo: 'peso', formato: fmt.pct }
    ]);
    const peso = d3.sum(top.filter(d => d.destacado), d => d.peso);
    return crearPuntos(sel('g-poblacion'), {
      filas: top, formato: d => `+${fmt.num(d)}`,
      color: d => (d.destacado ? COLOR.viv : COLOR.gris),
      tip: d => `<div class="titulo">${d.etiqueta}</div>${fmt.num(d.p2015)} → ${fmt.num(d.p2025)} habitantes<br>` +
        `${fmt.signo(d.var_pct, 1)} %, el ${fmt.pct(d.peso)} de todo el crecimiento`,
      descripcion: `Habitantes ganados entre 2015 y 2025: ${top.slice(0, 5).map(d => `${d.etiqueta} ${fmt.signo(d.gana)}`).join(', ')}.`,
      margenIzq: 130,
      anotacion: ({ g, val, centro }) => {
        const [mad, bcn] = top;
        const xL = val(mad.valor) + 95, y0 = centro(mad), y1 = centro(bcn);
        g.append('path').attr('class', 'flecha').attr('d', `M${xL},${y0} h8 V${y1} h-8`);
        anotar(g, { texto: `Entre las dos, el ${fmt.num(peso)} % de todo el crecimiento de España`, x: xL + 16, y: (y0 + y1) / 2 - 6, ancho: 180 });
      }
    });
  },

  s4() {
    // cuartiles de crecimiento de poblacion
    const datos = municipios.filter(d => d.sube != null && d.var_pob != null).sort((a, b) => a.var_pob - b.var_pob);
    const n = datos.length;
    const nombres = ['No crecen', 'Crecen poco', 'Crecen', 'Crecen mucho'];
    const grupos = nombres.map((nombre, q) => {
      const m = datos.slice(Math.floor(q * n / 4), Math.floor((q + 1) * n / 4));
      const sube = m.map(d => d.sube).sort(d3.ascending);
      const ext = d3.extent(m, d => d.var_pob);
      return {
        nombre, municipios: m,
        rango: q === 0 ? `hasta ${fmt.signo(ext[1], 1)} %` : q === 3 ? `más de ${fmt.signo(ext[0], 1)} %` : `de ${fmt.signo(ext[0], 1)} a ${fmt.signo(ext[1], 1)} %`,
        q1: d3.quantileSorted(sube, 0.25), mediana: d3.quantileSorted(sube, 0.5), q3: d3.quantileSorted(sube, 0.75),
        pctSobre: 100 * d3.mean(m, d => d.sube > IPC)
      };
    });
    tablaDatos(sel('t-grupos'), grupos, [
      { titulo: 'Grupo', campo: 'nombre' }, { titulo: 'Crecimiento de la población', campo: 'rango' },
      { titulo: 'Subida típica (mediana)', campo: 'mediana', formato: d => `${fmt.signo(d, 1)} %` },
      { titulo: 'Por encima de la inflación', campo: 'mediana', formato: d => `${fmt.signo(d - IPC, 1)} puntos` },
      { titulo: 'Municipios que superan la inflación', campo: 'pctSobre', formato: fmt.pct0 }
    ]);
    return crearGrupos(sel('g-grupos'), grupos, { ipc: IPC });
  },

  s4t() {
    // % de viviendas turisticas en 2024
    const cortes = [
      { nombre: 'Menos del 1 %', rango: 'casi sin pisos turísticos', desde: -Infinity, hasta: 1 },
      { nombre: 'Del 1 al 2 %', rango: 'pocos pisos turísticos', desde: 1, hasta: 2 },
      { nombre: 'Del 2 al 5 %', rango: 'bastantes pisos turísticos', desde: 2, hasta: 5 },
      { nombre: 'Más del 5 %', rango: 'muchos pisos turísticos', desde: 5, hasta: Infinity }
    ];
    const grupos = cortes.map(c => {
      const m = municipios.filter(d => d.sube != null && d.vut_pct != null && d.vut_pct >= c.desde && d.vut_pct < c.hasta);
      const sube = m.map(d => d.sube).sort(d3.ascending);
      return { ...c, municipios: m, mediana: d3.quantileSorted(sube, 0.5), pctSobre: 100 * d3.mean(m, d => d.sube > IPC),
               habitantes: d3.sum(m, d => d.poblacion) };
    });
    tablaDatos(sel('t-turismo'), grupos, [
      { titulo: 'Viviendas turísticas', campo: 'nombre' }, { titulo: 'Municipios', campo: 'municipios', formato: d => fmt.num(d.length) },
      { titulo: 'Habitantes', campo: 'habitantes', formato: fmt.num },
      { titulo: 'Subida típica (mediana)', campo: 'mediana', formato: d => `${fmt.signo(d, 1)} %` },
      { titulo: 'Por encima de la inflación', campo: 'mediana', formato: d => `${fmt.signo(d - IPC, 1)} puntos` },
      { titulo: 'Municipios que superan la inflación', campo: 'pctSobre', formato: fmt.pct0 }
    ]);
    return crearGrupos(sel('g-turismo'), grupos, {
      ipc: IPC, prefijo: '', variable: 'Viviendas turísticas', criterio: 'peso de las viviendas turísticas'
    });
  },

  s5() {
    tablaDatos(sel('t-oferta'), oferta, [
      { titulo: 'Año', campo: 'anio' }, { titulo: 'Hogares nuevos', campo: 'nuevos_hogares', formato: fmt.num },
      { titulo: 'Viviendas terminadas', campo: 'terminadas', formato: fmt.num },
      { titulo: 'de ellas, libres', campo: 'terminadas_libres', formato: fmt.num },
      { titulo: 'de ellas, protegidas', campo: 'terminadas_protegidas', formato: fmt.num }
    ]);
    return crearBrecha(sel('g-oferta'), oferta);
  },

  s6() {
    tablaDatos(sel('t-social'), social, [
      { titulo: 'País', campo: 'pais' }, { titulo: '% del parque', campo: 'pct', formato: fmt.pct }, { titulo: 'Año del dato', campo: 'anio' }
    ]);
    const ue = social.find(d => d.pais === 'Media UE');
    const paises = social.filter(d => d.pais !== 'Media UE')
      .map(d => ({ ...d, etiqueta: d.pais, valor: d.pct, destacado: d.pais === 'España' }));
    return crearPuntos(sel('g-social'), {
      filas: paises, formato: fmt.pct,
      color: d => (d.destacado ? COLOR.viv : COLOR.gris),
      referencia: { valor: ue.pct, etiqueta: `Media de la UE: ${fmt.pct(ue.pct)}`, color: COLOR.renta },
      tip: d => `<div class="titulo">${d.pais}</div>${fmt.pct(d.pct)} de las viviendas (${d.anio})`,
      descripcion: `Viviendas de alquiler social sobre el total: Países Bajos ${fmt.pct(paises[0].pct)}, media UE ${fmt.pct(ue.pct)}, España ${fmt.pct(paises.find(d => d.destacado).pct)}.`,
      margenIzq: 110,
      anotacion: ({ g, val, centro }) => {
        const es = paises.find(d => d.destacado);
        anotar(g, {
          texto: 'España, entre los países con menos vivienda social de Europa',
          x: val(es.valor) + 150, y: centro(es) - 46, ancho: 190,
          desde: [val(es.valor) + 146, centro(es) - 40], hasta: [val(es.valor) + 52, centro(es) - 4], curva: 0.3
        });
      }
    });
  },

  s7() {
    const etq = { 1: 'El 20 % que menos gana', 2: '2.º', 3: '3.º', 4: '4.º', 5: 'El 20 % que más gana' };
    const filas = esfuerzo.filter(d => d.grupo === 'Quintil de renta')
      .map(d => ({ ...d, etiqueta: etq[d.valor], valor: d.esfuerzo_mediano, destacado: d.valor === 1 }));
    tablaDatos(sel('t-esfuerzo'), esfuerzo, [
      { titulo: 'Grupo', campo: 'grupo' }, { titulo: 'Valor', campo: 'valor' },
      { titulo: 'Esfuerzo mediano', campo: 'esfuerzo_mediano', formato: fmt.pct },
      { titulo: '% que pasa del 40 %', campo: 'pct_mas_40', formato: fmt.pct },
      { titulo: 'Alquiler mediano', campo: 'alquiler_mediano', formato: fmt.eur },
      { titulo: 'Hogares en la muestra', campo: 'hogares_muestra', formato: fmt.num }
    ]);
    return crearPuntos(sel('g-esfuerzo'), {
      filas, vertical: true, maximo: 52, formato: fmt.pct0,
      color: d => (d.destacado ? COLOR.viv : COLOR.gris),
      referencia: { valor: 30, etiqueta: 'Esfuerzo excesivo: más del 30 %', color: COLOR.renta },
      tip: d => `<div class="titulo">${d.etiqueta}</div>Esfuerzo mediano: ${fmt.pct(d.esfuerzo_mediano)}<br>` +
        `Pasa del 40 %: ${fmt.pct0(d.pct_mas_40)} de los hogares<br>Alquiler mediano: ${fmt.eur(d.alquiler_mediano)}`,
      descripcion: `Esfuerzo mediano en alquiler por nivel de renta: ${filas.map(d => `${d.etiqueta} ${fmt.pct0(d.valor)}`).join(', ')}.`,
      anotacion: ({ g, val, centro }) => {
        const q1 = filas[0];
        anotar(g, {
          texto: `${fmt.pct0(q1.pct_mas_40)} de estos hogares dedica más del 40 % de su renta`,
          x: centro(filas[1]) + 10, y: val(48), ancho: 220,
          desde: [centro(filas[1]) + 6, val(47)], hasta: [centro(q1) + 16, val(q1.valor) - 4], curva: 0.3
        });
      }
    });
  },

  s8() {
    const g = crearEspagueti(sel('g-padres'), padres);
    const dato = (geo, sexo) => padres.filter(d => d.geo === geo && d.sexo === sexo).at(-1).pct;
    const sub = sexo => {
      const quien = { T: 'jóvenes', M: 'hombres', F: 'mujeres' }[sexo];
      sel('sub-padres').innerHTML = `Porcentaje de ${quien} de 18 a 34 años que viven con sus padres en <span class="c-viv">España</span> ` +
        `(${fmt.pct(dato('ES', sexo))} en 2025) y en la <span class="c-renta">UE</span> (${fmt.pct(dato('EU27_2020', sexo))}), 2010–2025.`;
    };
    sub('T');
    selector(sel('c-padres'), [{ valor: 'T', etiqueta: 'Total' }, { valor: 'F', etiqueta: 'Mujeres' }, { valor: 'M', etiqueta: 'Hombres' }],
      'T', s => { g.cambiarSexo(s); sub(s); }, 'Mostrar por sexo');
    const anchas = d3.groups(padres.filter(d => ['ES', 'EU27_2020'].includes(d.geo)), d => d.anio, d => d.geo)
      .map(([anio, g2]) => {
        const f = { anio };
        g2.forEach(([geo, filas]) => filas.forEach(r => { f[`${geo}_${r.sexo}`] = r.pct; }));
        return f;
      });
    tablaDatos(sel('t-padres'), anchas, [
      { titulo: 'Año', campo: 'anio' },
      { titulo: 'España', campo: 'ES_T', formato: fmt.pct }, { titulo: 'España, mujeres', campo: 'ES_F', formato: fmt.pct },
      { titulo: 'España, hombres', campo: 'ES_M', formato: fmt.pct }, { titulo: 'UE-27', campo: 'EU27_2020_T', formato: fmt.pct }
    ]);
    return g;
  },

  s9() {
    tablaDatos(sel('t-motivos'), motivos, [{ titulo: 'Motivo principal', campo: 'motivo' }, { titulo: '%', campo: 'pct', formato: fmt.pct }]);
    // redondeado a 100 cuadros
    const cuadros = [34, 13, 13, 24, 2, 14];
    const colores = [COLOR.viv, COLOR.viv2, COLOR.renta2, '#A6A6A6', COLOR.renta, '#DADADA'];
    const grupos = motivos.map((d, i) => ({ etiqueta: d.motivo, n: cuadros[i], color: colores[i], destacado: d.grupo === 'precio' }));
    return crearGofre(sel('g-motivos'), grupos,
      `De cada 100 jóvenes de 26 a 34 años que viven con sus padres: ${grupos.map(d => `${d.n} ${d.etiqueta}`).join('; ')}.`);
  },

  s10: () => ({ redibujar() {} })
};

// cada diapositiva se dibuja la primera vez que entra en pantalla
const montadas = new Map();
const observadorMontaje = new IntersectionObserver(entradas => {
  entradas.forEach(e => {
    const id = e.target.id;
    if (e.isIntersecting && escenas[id] && !montadas.has(id)) {
      montadas.set(id, escenas[id]());
      observadorMontaje.unobserve(e.target);
      const conclusion = e.target.querySelector('.conclusion');
      if (conclusion) setTimeout(() => conclusion.classList.add('visible'), reducirMovimiento ? 0 : 1600);
    }
  });
}, { threshold: 0.25 });

const secciones = [...document.querySelectorAll('.escena')];
secciones.forEach(s => observadorMontaje.observe(s));

let redimension;
window.addEventListener('resize', () => {
  clearTimeout(redimension);
  redimension = setTimeout(() => montadas.forEach(m => m.redibujar()), 200);
});

// cabecera: acto actual y barra de avance
const enlacesActo = [...document.querySelectorAll('.cab-actos a')];
const porActo = d3.group(secciones.filter(s => +s.dataset.acto > 0 && s.id !== 's10'), s => s.dataset.acto);
let actual = 0;
function marcarActo(seccion) {
  actual = secciones.indexOf(seccion);
  sel('cab-acto').textContent = seccion.dataset.nombre;
  const acto = seccion.dataset.acto;
  enlacesActo.forEach(a => {
    const lista = porActo.get(a.dataset.acto) ?? [];
    const pos = lista.indexOf(seccion);
    const avance = +a.dataset.acto < +acto || seccion.id === 's10' ? 100
      : a.dataset.acto === acto && pos >= 0 ? (100 * (pos + 1)) / lista.length : 0;
    a.querySelector('i').style.setProperty('--avance', `${avance}%`);
    if (a.dataset.acto === acto) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
  });
}
const observadorActual = new IntersectionObserver(entradas => {
  entradas.forEach(e => { if (e.isIntersecting) marcarActo(e.target); });
}, { threshold: 0.5 });
secciones.forEach(s => observadorActual.observe(s));

document.addEventListener('keydown', e => {
  const teclas = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 };
  if (!(e.key in teclas) || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.target.closest('input, textarea, select, .tabla-panel, .metodo[open], svg[tabindex]')) return;
  e.preventDefault();
  const destino = secciones[Math.max(0, Math.min(secciones.length - 1, actual + teclas[e.key]))];
  destino.scrollIntoView({ behavior: reducirMovimiento ? 'auto' : 'smooth' });
});
