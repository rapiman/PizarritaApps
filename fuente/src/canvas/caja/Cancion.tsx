import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import type { IdeaData } from '../idea/types';
import { leerConfig } from '../idea/types';
import { tr } from '../../traducir';
import { useSeguirRitmo } from './seguirRitmo';
import { useArrastrarFila } from './arrastrarFila';
import { esFilaDeCaja } from './ritmoComun';
import { usePerillas } from '../../estilo';
import { CampoNumero } from '../comun/CampoNumero';
import { CampoTexto } from '../comun/CampoTexto';
import { Perilla } from '../audio/Perilla';
import { abrirMezclador, usePublicarMezclador, type FuenteMezclador } from '../audio/Mezclador';
import { NombreVentana, BotonesVentana, type VentanaPropia } from './Instrumento';
import { sinMaster } from '../audio/mezcla';
import { MotorCancion, sinAvisar, cargarSonido, cfgDeParte, duracionParte, duracionPaso, golpeEn, limpiarConfig, type ConfigRitmo, type FilaRitmo, type Parte } from './ritmoAudio';
import { emitirSonido, escucharSonido, ideaDeLlave } from '../audio/sonidoVivo';
import { createPortal } from 'react-dom';
import { MenuPrograma, type Menu } from '../comun/MenuPrograma';
import { mmss as mmssComun } from '../comun/tiempo';
import { filaMotor, columnasDePasos, huecoAntesDe } from './cajaDatos';

// LA CANCIÓN: una caja de ritmos con cajas pegadas adentro.
//
// Sigue siendo una caja: SUS SONIDOS PEGADOS SON SUS FILAS, y ese patrón propio es la
// primera parte (las veces que diga `veces` de la caja). Después vienen las cajas
// pegadas, una tras otra en el orden de la puesta, cada una las veces que diga su
// puesta. Una sola barra mide el conjunto. Cada caja conserva su tempo, salvo que la
// canción imponga el suyo («manda», en la configuración). Las cajas pegadas se manejan
// como las filas: la manija adelante las saca, las flechas las reordenan, el número de
// veces se escribe al lado.
//
// Suelta, una canción se toca de punta a punta y para (o se repite, con su casilla de
// loop). Pegada a un video, lo acompaña dando vueltas, como una caja.

interface ConfigParte {
  veces?: number;
  rotulo?: string;
}

const PROPIA = 'propia';

function mmss(s: number): string {
  return mmssComun(s, { redondear: true });
}

// CUÁNTO DURA UNA PARTE: el largo de la caja, o el de su fila con piano roll más larga
// (una melodía de cuatro compases sobre un ritmo de uno suena entera).
function pasosDe(cfg: ConfigRitmo, filas: FilaRitmo[]): number {
  return Math.max(cfg.pasos, ...filas.filter((f) => f.notas).map((f) => f.largo));
}

// Las partes: el patrón propio primero (si la caja tiene filas), después las cajas.
export function partesDe(
  filasPropias: IdeaData[],
  cfg: ConfigRitmo,
  cajas: IdeaData[],
  hijosDe: (idea: number) => IdeaData[],
): Parte[] {
  const partes: Parte[] = [];
  if (filasPropias.length > 0) {
    // Su mixer va SIN master: el master de la canción es el de MotorCancion, por donde
    // pasan todas las partes (ver `MotorCancion.mezcla`).
    // …y sin volumen propio: el de la caja-canción lo pone MotorCancion para todas las partes.
    const cfgPropia = { ...cfg, mixer: sinMaster(cfg.mixer), volumen: 100 };
    const filas = filasPropias.map((f) => filaMotor(f, cfgPropia));
    partes.push({ tipo: 'caja', llave: PROPIA, veces: cfg.veces, filas, cfg: { ...cfgPropia, pasos: pasosDe(cfgPropia, filas) } });
  }
  for (const h of cajas) {
    const c = leerConfig(h.configcopia) as ConfigParte;
    const veces = Number(c.veces) > 0 ? Math.round(Number(c.veces)) : 1;
    const cfgH = limpiarConfig((leerConfig(h.config) as { ritmo?: Partial<ConfigRitmo> }).ritmo);
    const filas = hijosDe(Number(h.idea))
      .filter((f) => Number(f.lugar) === 1 && esFilaDeCaja(f))
      .sort((a, b) => Number(a.orden) - Number(b.orden) || Number(a.idea) - Number(b.idea))
      .map((f) => filaMotor(f, cfgH));
    partes.push({ tipo: 'caja', llave: `${h.superior}:${h.idea}`, veces, filas, cfg: { ...cfgH, pasos: pasosDe(cfgH, filas) } });
  }
  return partes;
}

function ParteFila({
  h,
  indice,
  parte,
  tempo,
  actual,
  puedeTocar,
  guardarParte,
  mover,
  soltarParte,
  abrir,
}: {
  h: IdeaData;
  indice: number;
  parte: Parte;
  tempo: number | null;
  actual: boolean;
  puedeTocar: boolean;
  guardarParte: (h: IdeaData, patch: Record<string, unknown>) => void;
  mover: (indice: number, delta: number) => void;
  soltarParte?: (h: IdeaData, pos: { x: number; y: number }) => void;
  abrir?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const conManija = !!soltarParte && puedeTocar;
  useArrastrarFila(ref, conManija, soltarParte ? (pos) => soltarParte(h, pos) : undefined);
  const c = leerConfig(h.configcopia) as ConfigParte;
  const nombre = c.rotulo || tr('cancion_caja_n', 'Caja {n}').replace('{n}', String(indice + 1));
  return (
    <div className={`cn_parte${actual ? ' cn_actual' : ''}${conManija ? ' cr_con_manija' : ''}`} ref={ref}>
      {conManija && <span className="cr_manija" title={tr('ritmo_manija', 'Arrastrar fuera de la hoja para sacar el sonido')} />}
      <span className="cn_tipo cn_tipo_caja">
        <i className="bi bi-grid-3x3-gap-fill"></i>
      </span>
      <CampoTexto
        clase="cn_nombre"
        valor={c.rotulo || ''}
        maxLargo={16}
        marcador={nombre}
        disabled={!puedeTocar}
        alCambiar={(v) => guardarParte(h, { rotulo: v })}
      />
      <label className="cn_veces" title={tr('cancion_veces', 'Cuántas veces seguidas')}>
        <span>×</span>
        <CampoNumero
          valor={parte.veces}
          min={1}
          max={64}
          salto={4}
          disabled={!puedeTocar}
          alCambiar={(v) => guardarParte(h, { veces: v })}
        />
      </label>
      <span className="cn_dura">{mmss(duracionParte(parte, tempo))}</span>
      {abrir && (
        <button type="button" className="cn_abrir" title={tr('entrar', 'Entrar')} onClick={abrir}>
          <i className="bi bi-box-arrow-in-right" aria-hidden="true"></i>
        </button>
      )}
      {puedeTocar && (
        <span className="cn_flechas">
          <button type="button" title={tr('subir', 'Subir')} onClick={() => mover(indice, -1)}>
            ▲
          </button>
          <button type="button" title={tr('bajar', 'Bajar')} onClick={() => mover(indice, 1)}>
            ▼
          </button>
        </span>
      )}
    </div>
  );
}

export function Cancion({
  filasPropias,
  cajas,
  hijosDe,
  cfg,
  loop,
  puedeTocar,
  onLoop,
  guardarCaja,
  guardarParte,
  reordenar,
  soltarParte,
  rejilla,
  compacta,
  sigueA,
  llaveCaja,
  ventana,
  crearParte,
  abrirParte,
}: {
  // LO QUE PONE QUIEN CONTIENE LA CANCIÓN (2026-12-11, docs/anfitrion.md): una caja vacía como parte
  // nueva (Pizarrita la crea en la pizarra) y entrar a una parte para editarla (fuera de Pizarrita; en
  // Pizarrita se entra por la pizarra).
  crearParte?: () => Promise<void>;
  abrirParte?: (h: IdeaData) => void;
  // Su propia ventana, como la caja (ver CajaRitmos).
  ventana?: VentanaPropia;
  // Para el MIXER de la canción: sus pistas son las de su patrón propio y su master es
  // el de la canción entera.
  llaveCaja?: string;
  filasPropias: IdeaData[]; // los sonidos pegados de la caja: su patrón propio
  cajas: IdeaData[]; // las cajas pegadas, ya en orden
  hijosDe: (idea: number) => IdeaData[];
  cfg: ConfigRitmo; // la config de la canción (tempo, veces del patrón propio, y si manda)
  loop: boolean;
  puedeTocar: boolean;
  onLoop?: (v: boolean) => void;
  guardarCaja: (patch: Partial<ConfigRitmo>) => void;
  guardarParte: (h: IdeaData, patch: Record<string, unknown>) => void;
  reordenar: (ideas: number[]) => void;
  soltarParte?: (h: IdeaData, pos: { x: number; y: number }) => void;
  // La rejilla del patrón propio (la dibuja `CajaRitmos` sin su barra), adentro.
  rejilla?: ReactNode;
  compacta?: boolean;
  sigueA?: string;
}) {
  const motor = useRef<MotorCancion | null>(null);
  if (!motor.current) motor.current = new MotorCancion();
  const tempo = cfg.manda ? cfg.bpm : null;
  const partes = useMemo(() => partesDe(filasPropias, cfg, cajas, hijosDe), [filasPropias, cfg, cajas, hijosDe]);
  const total = partes.reduce((s, p) => s + duracionParte(p, tempo), 0);
  const [pos, setPos] = useState({ t: -1, parte: -1 });
  const conPropia = partes.length > 0 && partes[0].llave === PROPIA;
  const { ritmoCompleto, menusArriba } = usePerillas();

  useEffect(() => {
    motor.current!.poner(partes, tempo, cfg.mixer, cfg.volumen);
  }, [partes, tempo, cfg.mixer, cfg.volumen]);
  useEffect(() => {
    motor.current!.loop = !!sigueA || loop;
  }, [loop, sigueA]);
  // EL PLAY COMPARTIDO (sonidoVivo.ts): play y stop de la canción suenan en todos los que
  // miran la pizarrita. Siguiendo a un video no: ahí cada uno sigue el suyo.
  const ideaSonido = sigueA ? 0 : ideaDeLlave(llaveCaja);
  useEffect(() => {
    const m = motor.current!;
    if (!ideaSonido) return;
    m.alSonar = (a) => {
      if (a.que === 'play' || a.que === 'parar') emitirSonido({ idea: ideaSonido, ...a });
    };
    const dejar = escucharSonido(ideaSonido, (x) => {
      sinAvisar(m, () => {
        if (x.que === 'play') m.iniciarEn(x.t || 0);
        else if ((x.que === 'parar' || x.que === 'pausa') && m.sonando) m.parar();
      });
    });
    return () => {
      dejar();
      m.alSonar = null;
    };
  }, [ideaSonido]);
  useEffect(() => {
    const m = motor.current!;
    m.alPosicion = (t, parte) => setPos({ t, parte });
    return () => {
      m.soltar();
      m.alPosicion = null;
    };
  }, []);

  const acompanando = useSeguirRitmo(sigueA || '', motor.current!, !!sigueA);
  const sonando = sigueA ? acompanando : pos.t >= 0;
  // Mientras bajan los sonidos de todas las partes, el play es un anillo que gira.
  const [cargando, setCargando] = useState(false);
  // Solo cuando cambia lo que hay que bajar: las partes se arman de nuevo en cada refresco
  // del tablero y el anillo parpadeaba con cada aviso del tiempo real (2026-09-25).
  const llaveCarga = Array.from(new Set(partes.flatMap((p) => (p.tipo === 'caja' ? p.filas.map((f) => f.src) : [p.src])).filter(Boolean))).join('|');
  useEffect(() => {
    const fuentes = llaveCarga ? llaveCarga.split('|') : [];
    if (fuentes.length === 0) {
      setCargando(false);
      return;
    }
    let vigente = true;
    setCargando(true);
    void Promise.all([...fuentes.map((s) => cargarSonido(s)), motor.current!.listo()]).then(() => {
      if (vigente) setCargando(false);
    });
    return () => {
      vigente = false;
    };
  }, [llaveCarga]);

  const fuenteMezclador: FuenteMezclador | null = llaveCaja
    ? {
        llave: llaveCaja,
        titulo: tr('cancion', 'Canción'),
        cfg: cfg.mixer,
        filas: filasPropias.map((h, i) => {
          const f = filaMotor(h, cfg);
          const c = leerConfig(h.configcopia) as { rotulo?: string };
          return { llave: f.llave, nombre: c.rotulo || String(i + 1), pista: f.pista };
        }),
        puedeTocar,
        guardar: (m) => guardarCaja({ mixer: m }),
        asignarPista: (llave, pista) => {
          const h = filasPropias.find((x) => `${x.superior}:${x.idea}` === llave);
          if (h) guardarParte(h, { pista });
        },
        sonido: () => ({ pistas: motor.current!.motorDe(PROPIA).mezcla(), master: motor.current!.mezcla() }),
      }
    : null;
  usePublicarMezclador(fuenteMezclador);

  const alternar = () => {
    const m = motor.current!;
    if (m.sonando) m.parar();
    else m.iniciar();
  };
  // Un clic en la barra salta ahí (y arranca, si estaba parada).
  const saltar = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (sigueA || !(total > 0)) return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = ((e.clientX - r.left) / r.width) * total;
    motor.current!.iniciarEn(Math.max(0, Math.min(total - 0.01, t)));
  };
  const mover = (i: number, delta: number) => {
    const j = i + delta;
    if (j < 0 || j >= cajas.length) return;
    const ids = cajas.map((h) => Number(h.idea));
    [ids[i], ids[j]] = [ids[j], ids[i]];
    reordenar(ids);
  };
  // El índice de la parte en la lista de cajas (la propia va aparte, adelante).
  const indiceParte = (i: number) => (conPropia ? i + 1 : i);

  const barra = (
    <div className="cn_barra" onClick={saltar} title={mmss(total)}>
      {partes.map((p, i) => (
        <span
          key={p.llave}
          className={`cn_tramo cn_tramo_${p.llave === PROPIA ? 'propia' : 'caja'}${pos.parte === i ? ' cn_tramo_actual' : ''}`}
          style={{ width: `${total > 0 ? (duracionParte(p, tempo) / total) * 100 : 0}%` }}
        />
      ))}
      {pos.t >= 0 && total > 0 && <span className="cn_cabezal" style={{ left: `${(pos.t / total) * 100}%` }} />}
    </div>
  );

  const play = sigueA ? (
    <span className={`cr_play cr_sigue${sonando ? ' cr_play_on' : ''}`} title={tr('ritmo_sigue', 'Suena con el video: la lleva su reproductor')}>
      <i className="bi bi-link-45deg"></i>
    </span>
  ) : (
    <button
      type="button"
      className={`cr_play${sonando ? ' cr_play_on' : ''}${cargando ? ' cr_cargando' : ''}`}
      title={cargando ? tr('ritmo_cargando', 'Bajando los sonidos…') : sonando ? tr('ritmo_parar', 'Parar') : tr('ritmo_tocar', 'Tocar')}
      onClick={alternar}
      disabled={partes.length === 0 || cargando}
    >
      <span className="pz-i cr_play_icono" data-icono={sonando ? 'pausa' : 'play'} />
    </button>
  );

  // EL PATRÓN QUE VA SONANDO, desde afuera (2026-09-22, JP; `--pz-ritmo-afuera:
  // completa`): el nombre de la parte y su rejilla, con el paso que suena encendido. Va
  // cambiando solo mientras la canción avanza; parada, muestra la primera parte.
  const iVista = pos.parte >= 0 ? pos.parte : 0;
  const parteVista = partes[iVista];
  const cfgVista = parteVista ? cfgDeParte(parteVista, tempo) : null;
  let pasoVista = -1;
  if (parteVista && cfgVista && pos.parte === iVista && pos.t >= 0) {
    const inicio = partes.slice(0, iVista).reduce((acc, p) => acc + duracionParte(p, tempo), 0);
    pasoVista = Math.floor((pos.t - inicio) / duracionPaso(cfgVista)) % cfgVista.pasos;
  }
  const nombreDeParte = (i: number): string => {
    const p = partes[i];
    if (!p) return '';
    if (p.llave === PROPIA) return tr('cancion_propia', 'Esta caja');
    const k = conPropia ? i - 1 : i;
    const h = cajas[k];
    const c = h ? (leerConfig(h.configcopia) as ConfigParte) : {};
    return c.rotulo || tr('cancion_caja_n', 'Caja {n}').replace('{n}', String(k + 1));
  };
  const patronVista =
    // Compleja (2026-09-29): la que eligió la canción (`ritmo.afuera`) o la del sistema.
    (cfg.afuera ? cfg.afuera === 'compleja' : ritmoCompleto) && parteVista && parteVista.tipo === 'caja' && cfgVista ? (
      <div className="cn_patron_actual">
        <div className="cn_patron_nombre">
          {`${iVista + 1}/${partes.length} · ${nombreDeParte(iVista)}`}
          <span className="cn_patron_tempo">{cfgVista.bpm}</span>
          <span className="cn_patron_bpm">bpm</span>
        </div>
        <div className="cr_rejilla" style={{ ['--cr_pasos' as string]: cfgVista.pasos, ['--cr_cols' as string]: columnasDePasos(cfgVista) }}>
          {parteVista.filas.map((f) => (
            <div className={`cr_fila cr_general${f.silenciada ? ' cr_muda' : ''}`} key={f.llave}>
              {Array.from({ length: cfgVista.pasos }, (_, p) => {
                const g = golpeEn(f.patron, p % Math.max(1, f.largo));
                const clases = ['cr_celda'];
                if (g === 'x') clases.push('cr_x');
                if (g === 'X') clases.push('cr_X');
                if (p % cfgVista.subdivision === 0) clases.push('cr_tiempo');
                if (p === pasoVista) clases.push('cr_ahora');
                const celda = <span key={p} className={clases.join(' ')} />;
                if (!huecoAntesDe(p, cfgVista)) return celda;
                return (
                  <Fragment key={p}>
                    <span className="cr_hueco" />
                    {celda}
                  </Fragment>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    ) : null;

  if (compacta) {
    return (
      <div className={`caja_ritmos cancion cr_compacta${sonando ? ' cr_sonando' : ''}${ventana ? ' cr_ventana' : ''}`}>
        <div className="cr_barra">
          {ventana && <NombreVentana nombre={ventana.nombre} />}
          {play}
          <span className="cr_tempo">{tr('cancion_partes_n', '{n} partes').replace('{n}', String(partes.length))}</span>
          <Perilla
            valor={cfg.volumen}
            min={0}
            max={100}
            defecto={100}
            disabled={!puedeTocar}
            clase="cr_vol_caja"
            alternar={0}
            titulo={tr('ritmo_volumen_caja', 'Volumen de la caja')}
            texto={(v) => `${v}%`}
            alCambiar={(v) => guardarCaja({ volumen: v })}
          />
          <span className="cr_cuantas">
            {pos.t >= 0 ? `${mmss(pos.t)} / ` : ''}
            {mmss(total)}
          </span>
          {ventana && <BotonesVentana alMinimizar={ventana.alMinimizar} alCerrar={ventana.alCerrar} />}
        </div>
        {partes.length > 0 && barra}
        {patronVista}
      </div>
    );
  }

  // EL MENÚ PROPIO DE LA CANCIÓN (2026-09-28, JP: «canción quizá debería tener su propio
  // menú»): Canción (tocar, repetir, el tempo que manda, mixer), Partes (ir a cada una) e
  // Insertar (una caja vacía como parte nueva). Arriba en los temas que llevan los menús arriba.
  const inicioDe = (i: number) => partes.slice(0, i).reduce((acc, p) => acc + duracionParte(p, tempo), 0);
  const menusCancion: Menu[] = [
    {
      nombre: tr('cancion', 'Canción'),
      items: [
        { texto: sonando ? tr('ritmo_parar', 'Parar') : tr('ritmo_tocar', 'Tocar'), atajo: 'Espacio', accion: alternar, deshabilitado: !!sigueA || partes.length === 0 || cargando },
        { texto: tr('cancion_desde_inicio', 'Tocar desde el comienzo'), accion: () => motor.current!.iniciarEn(0), deshabilitado: !!sigueA || partes.length === 0 || cargando },
        { separador: true },
        { texto: tr('cancion_loop', 'Repetir al terminar'), marcado: loop, accion: () => onLoop?.(!loop), deshabilitado: !onLoop || !!sigueA },
        { texto: tr('cancion_manda', 'El tempo de la canción manda sobre el de cada caja'), marcado: !!cfg.manda, accion: () => guardarCaja({ manda: !cfg.manda }), deshabilitado: !puedeTocar },
        // CAJA MADRE (2026-10-08): las cajas de adentro suenan todas juntas, no una tras otra.
        { texto: tr('ritmo_juntas_menu', 'Todas juntas (caja madre)'), marcado: false, accion: () => guardarCaja({ juntas: true }), deshabilitado: !puedeTocar },
        { separador: true },
        { texto: tr('ritmo_mixer', 'Mixer'), accion: () => fuenteMezclador && abrirMezclador(fuenteMezclador), deshabilitado: !fuenteMezclador || !puedeTocar },
      ],
    },
    {
      nombre: tr('cancion_partes', 'Partes'),
      items: partes.length
        ? partes.map((_, i) => ({
            texto: `${i + 1}. ${nombreDeParte(i)}`,
            marcado: pos.parte === i,
            accion: () => motor.current!.iniciarEn(inicioDe(i)),
            deshabilitado: !!sigueA || cargando,
          }))
        : [{ texto: tr('cancion_sin_partes', '(sin partes)'), deshabilitado: true }],
    },
    {
      nombre: tr('menu_insertar', 'Insertar'),
      items: [{ texto: tr('cancion_parte_nueva', 'Una caja vacía como parte nueva'), accion: () => void crearParte?.(), deshabilitado: !puedeTocar || !crearParte }],
    },
  ];
  const nodoMenus = menusArriba ? document.getElementById('pz-nav-programa') : null;
  const menuCancion = nodoMenus ? createPortal(<MenuPrograma menus={menusCancion} clase="cn_menu" />, nodoMenus) : <MenuPrograma menus={menusCancion} clase="cn_menu" />;

  return (
    <div className={`caja_ritmos cancion${sonando ? ' cr_sonando' : ''}${ventana ? ' cr_ventana' : ''}`}>
      {menuCancion}
      <div className="cr_barra">
        {ventana && <NombreVentana nombre={ventana.nombre} />}
        {play}
        <span className="cr_tempo">{tr('cancion', 'Canción')}</span>
        <span className="cr_cuantas">
          {pos.t >= 0 ? `${mmss(pos.t)} / ` : ''}
          {mmss(total)}
          {` · ${cfg.bpm} bpm${cfg.manda ? ` (${tr('cancion_manda_corto', 'manda')})` : ''}`}
        </span>
        {onLoop && !sigueA && (
          <label className="cn_loop" title={tr('cancion_loop', 'Repetir al terminar')}>
            <input type="checkbox" checked={loop} onChange={(e) => onLoop(e.target.checked)} />
            <i className="bi bi-arrow-repeat"></i>
          </label>
        )}
        <Perilla
            valor={cfg.volumen}
            min={0}
            max={100}
            defecto={100}
            disabled={!puedeTocar}
            clase="cr_vol_caja"
            alternar={0}
            titulo={tr('ritmo_volumen_caja', 'Volumen de la caja')}
            texto={(v) => `${v}%`}
            alCambiar={(v) => guardarCaja({ volumen: v })}
          />
        {/* Solo lectura: el mixer no se abre (JP, 2026-09-24). */}
        {fuenteMezclador && puedeTocar && (
          <button type="button" className="cr_mixer" title={tr('ritmo_mixer', 'Mixer')} onClick={() => abrirMezclador(fuenteMezclador)}>
            <i className="bi bi-sliders"></i>
          </button>
        )}
        {ventana && <BotonesVentana alMinimizar={ventana.alMinimizar} alCerrar={ventana.alCerrar} />}
      </div>
      {partes.length > 0 && barra}
      {/* EL PATRÓN PROPIO: las filas de esta caja, como en cualquier caja, y cuántas
          veces suena antes de pasar a las cajas pegadas. */}
      <div className={`cn_propia${pos.parte === 0 && conPropia ? ' cn_actual' : ''}`}>
        <div className="cn_propia_cabecera">
          <span className="cn_tipo cn_tipo_propia">
            <i className="bi bi-grid-3x3-gap-fill"></i>
          </span>
          <span className="cn_nombre_propia">{tr('cancion_propia', 'Esta caja')}</span>
          {conPropia && (
            <>
              <label className="cn_veces" title={tr('cancion_veces', 'Cuántas veces seguidas')}>
                <span>×</span>
                <CampoNumero
                  valor={cfg.veces}
                  min={1}
                  max={64}
                  salto={4}
                  disabled={!puedeTocar}
                  alCambiar={(v) => guardarCaja({ veces: v })}
                />
              </label>
              <span className="cn_dura">{mmss(duracionParte(partes[0], tempo))}</span>
            </>
          )}
        </div>
        {rejilla}
      </div>
      {cajas.length === 0 ? (
        <div className="cr_vacia">{tr('cancion_vacia', 'Pegue cajas de ritmos adentro para que suenen después, una tras otra')}</div>
      ) : (
        <div className="cn_partes">
          {cajas.map((h, i) => (
            <ParteFila
              key={`${h.superior}:${h.idea}`}
              h={h}
              indice={i}
              parte={partes[indiceParte(i)]}
              tempo={tempo}
              actual={pos.parte === indiceParte(i)}
              puedeTocar={puedeTocar}
              guardarParte={guardarParte}
              mover={mover}
              soltarParte={soltarParte}
              abrir={abrirParte ? () => abrirParte(h) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// LA CANCIÓN PEGADA A UN VIDEO, VISTA DESDE AFUERA: solo sonido, dando vueltas.
export function CancionPegada({
  padre,
  filasPropias,
  cajas,
  hijosDe,
  cfg,
}: {
  padre: string;
  filasPropias: IdeaData[];
  cajas: IdeaData[];
  hijosDe: (idea: number) => IdeaData[];
  cfg: ConfigRitmo;
}) {
  const motor = useRef<MotorCancion | null>(null);
  if (!motor.current) motor.current = new MotorCancion();
  const tempo = cfg.manda ? cfg.bpm : null;
  const partes = useMemo(() => partesDe(filasPropias, cfg, cajas, hijosDe), [filasPropias, cfg, cajas, hijosDe]);
  useEffect(() => {
    motor.current!.poner(partes, tempo, cfg.mixer, cfg.volumen);
    motor.current!.loop = true;
  }, [partes, tempo, cfg.mixer, cfg.volumen]);
  useEffect(() => {
    const m = motor.current!;
    return () => m.soltar();
  }, []);
  useSeguirRitmo(padre, motor.current!, true);
  return null;
}
