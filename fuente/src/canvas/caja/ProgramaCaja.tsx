// LA CAJA DE RITMOS FUERA DE PIZARRITA (2026-12-11, docs/anfitrion.md; JP: «2 dale»). El programa chico
// que aloja a la caja (`CajaRitmos`) con cualquier anfitrión, como ProgramaMultipista aloja al editor.
// Lo de Pizarrita (crear filas en la pizarra, subir al servidor, el browser de otras cajas, la cuenta
// del taller) está en programas/ProgramaRitmo.tsx; acá todo sale de `useAnfitrion()`:
//   · la caja guarda su configuración en el documento (`config.ritmo`), como en Pizarrita;
//   · las FILAS son las piezas del documento (sonidos, instrumentos, videos): su configuración es la de
//     la pieza y su puesta (el patrón de esta caja) la de la pieza puesta acá;
//   · un sampler, lo grabado y las muestras de un tracker entran como piezas con su archivo adentro.
//   · LA CANCIÓN (2026-12-16): las cajas de adentro son piezas `ritmo` del documento y sus filas son
//     piezas dentro de ellas (`piezasDe`). Se entra a una con su botón, y se vuelve con «Salir de la caja».
// Sin el browser de otras cajas y sin tiempo real.
//
// No importa nada de Pizarrita (pruebas/fronteras.prueba.ts).
import { useEffect, useRef, useState } from 'react';
import { useAnfitrion, type Anfitrion, type Pieza } from '../anfitrion/anfitrion';
import type { IdeaData } from '../idea/types';
import { CajaRitmos } from './CajaRitmos';
import { Cancion } from './Cancion';
import { limpiarConfig, type ConfigRitmo } from './ritmoAudio';
import { esFilaDeCaja } from './ritmoComun';
import type { Grabado } from './GrabarFila';

/** Una pieza del documento como la fila que la caja sabe leer. */
function filaDe(p: Pieza): IdeaData {
  return {
    idea: p.id,
    superior: p.duenoId,
    lugar: 1,
    tipo: p.tipo,
    texto: p.archivo || '',
    duracion: p.duracion ?? null,
    config: JSON.stringify({ nombre: p.nombre, ...p.config }),
    configcopia: JSON.stringify(p.puesta),
    nivel: 0,
    x: 0,
    y: 0,
    w: 0,
    r: 0,
    orden: p.orden,
  } as IdeaData;
}

// VARIAS CAJAS EN LA MISMA PÁGINA (2026-12-24): el mixer y el piano roll reconocen a su caja por la
// llave, y afuera todos los documentos son el 1. La primera caja es la 1, la segunda la 2…
const enUso = new Set<number>();
function useCual(): number {
  const [cual] = useState(() => {
    let n = 1;
    while (enUso.has(n)) n += 1;
    enUso.add(n);
    return n;
  });
  useEffect(() => {
    enUso.add(cual);
    return () => void enUso.delete(cual);
  }, [cual]);
  return cual;
}

type PropsCaja = Parameters<typeof CajaRitmos>[0];

/** Lo que una caja (la del documento o una de adentro) le pide a quien la contiene. `dueno`: 1 para la del
 *  documento, o el número de la caja de adentro; `cual`, el de la caja en la página. */
function propsDeCaja(a: Anfitrion, dueno: number, cual: number, cfg: ConfigRitmo, guardarCaja: (patch: Partial<ConfigRitmo>) => void): Omit<PropsCaja, 'filas'> {
  const doc = a.documento;
  const editar = a.sesion.permisos.editar;
  const dentroDe = dueno === 1 ? undefined : dueno;
  const agregarSonidoFila = async (archivo: File, puesta: Record<string, unknown>, recorte?: [number, number]): Promise<number> =>
    (await a.archivos.agregar(archivo, { puesta, dentroDe, ...(recorte ? { recorte } : {}) })) ?? 0;
  const crearFilas = async (fs: { idea: Record<string, unknown>; puesta: Record<string, unknown> }[]) => {
    for (const f of fs) if ((await doc.crearPieza('instrumento', { config: f.idea, puesta: f.puesta, dentroDe })) === null) throw new Error('no se creó la fila');
  };
  // Lo grabado: como en Pizarrita, un golpe en el primer paso para que se oiga ya.
  const grabarFila = async (g: Grabado): Promise<number> => {
    const patron = 'x' + '-'.repeat(Math.max(0, cfg.pasos - 1));
    const puesta: Record<string, unknown> = { disparo: g.largo ? 'entero' : 'golpe' };
    if (!cfg.patron || cfg.patron === 1) puesta.patron = patron;
    else puesta.pp = { [String(cfg.patron)]: { patron } };
    const id = await agregarSonidoFila(g.archivo, puesta, g.recorte);
    if (!(id > 0)) throw new Error('no se guardó');
    return id;
  };
  const agregarSampler = async () => {
    const files = await a.archivos.elegir({ acepta: 'audio/*,.mp3,.wav,.ogg,.m4a,.flac', varios: true });
    for (const f of files) await agregarSonidoFila(f, {});
  };
  return {
    cfg,
    puedeTocar: editar || a.sesion.permisos.tocar,
    guardarCaja,
    guardarFila: (h, patch) => doc.guardarPuesta(Number(h.idea), patch),
    guardarIdeaFila: (h, patch) => doc.guardarPieza(Number(h.idea), patch),
    reordenarFilas: editar ? (ids) => doc.reordenar(ids) : undefined,
    agregarInstrumento: editar ? () => void doc.crearPieza('instrumento', { dentroDe }) : undefined,
    crearFilas: editar ? crearFilas : undefined,
    crearFilasImportar: editar ? crearFilas : undefined,
    agregarSampler: editar ? () => void agregarSampler() : undefined,
    grabarFila: editar ? grabarFila : undefined,
    borrarFila: editar ? async (h) => void (await doc.sacarPieza(Number(h.idea))) : undefined,
    agregarSonidoFila: editar ? async (archivo, puesta) => (await agregarSonidoFila(archivo, puesta)) > 0 : undefined,
    idCaja: dueno === 1 ? doc.id : dueno,
    llaveCaja: `pz-caja${cual > 1 ? cual : ''}-${doc.id}${dueno === 1 ? '' : `-${dueno}`}`,
    adentro: true,
  };
}

export function ProgramaCaja() {
  const anfitrion = useAnfitrion();
  const ahora = useRef(anfitrion);
  ahora.current = anfitrion;
  const doc = anfitrion.documento;
  const t = anfitrion.texto;
  const editar = anfitrion.sesion.permisos.editar;
  const cfg = limpiarConfig((doc.config as { ritmo?: Partial<ConfigRitmo> }).ritmo);
  const guardarCaja = (patch: Partial<ConfigRitmo>) => ahora.current.documento.guardarConfig({ ritmo: { ...cfg, ...patch } });
  const filas = doc.piezas.map(filaDe).filter(esFilaDeCaja);
  const cajas = doc.piezas.filter((p) => p.tipo === 'ritmo').map(filaDe);
  const hijosDe = (id: number) => doc.piezasDe(id).map(filaDe);
  const crearParte = editar
    ? async () => {
        await ahora.current.documento.crearPieza('ritmo');
      }
    : undefined;
  const juego = doc.juego;
  const cual = useCual();
  const base = propsDeCaja(anfitrion, 1, cual, cfg, guardarCaja);

  // Adentro de una caja de la canción: sus filas son las piezas dentro de ella.
  const [abierta, setAbierta] = useState<number | null>(null);
  const caja = abierta !== null ? doc.piezas.find((p) => p.id === abierta) : undefined;
  if (caja) {
    const cfgCaja = limpiarConfig((caja.config as { ritmo?: Partial<ConfigRitmo> }).ritmo);
    const guardarHija = (patch: Partial<ConfigRitmo>) => ahora.current.documento.guardarPieza(caja.id, { ritmo: { ...cfgCaja, ...patch } });
    return (
      <div className="pzc_caja">
        <button type="button" className="pza_boton pzc_salir" onClick={() => setAbierta(null)}>
          <i className="bi bi-arrow-left" aria-hidden="true"></i> {t('ritmo_m_salir', 'Salir de la caja')}
        </button>
        <CajaRitmos key={caja.id} filas={hijosDe(caja.id).filter(esFilaDeCaja)} {...propsDeCaja(anfitrion, caja.id, cual, cfgCaja, guardarHija)} titulo={caja.nombre} />
      </div>
    );
  }

  return (
    <div className="pzc_caja">
      {cajas.length > 0 && cfg.juntas !== true ? (
        <Cancion
          filasPropias={filas}
          cajas={cajas}
          hijosDe={hijosDe}
          cfg={cfg}
          loop={doc.config.loop === true}
          puedeTocar={base.puedeTocar}
          onLoop={base.puedeTocar ? (v) => ahora.current.documento.guardarConfig({ loop: v }) : undefined}
          guardarCaja={guardarCaja}
          guardarParte={(h, patch) => ahora.current.documento.guardarPuesta(Number(h.idea), patch)}
          llaveCaja={base.llaveCaja}
          reordenar={(ids) => ahora.current.documento.reordenar(ids)}
          crearParte={crearParte}
          abrirParte={(h) => setAbierta(Number(h.idea))}
          rejilla={<CajaRitmos soloRejilla filas={filas} {...base} llaveRollo={base.llaveCaja} />}
        />
      ) : (
        <CajaRitmos
          filas={filas}
          {...base}
          crearParte={crearParte}
          titulo={doc.nombre}
          juego={juego?.estado as PropsCaja['juego']}
          guardarJuego={juego ? (j) => juego.guardar(j) : undefined}
        />
      )}
    </div>
  );
}
