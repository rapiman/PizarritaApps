// EL AZAR DE LA CAJA DE RITMOS (2026-10-06, JP: «configurar datos random»). El motor sortea
// (ritmoAudio.ts, `ConfigAzar`); acá, el botón que lo prende y su ventana de opciones. Lo de
// cada fila (su probabilidad) va en el panel de la fila, y la de cada golpe con el botón
// derecho sobre el paso (cajaPiezas.tsx).

import { tr } from '../../traducir';
import { CampoNumero } from '../comun/CampoNumero';
import { REP_DEFECTO, type ConfigAzar, type ConfigRitmo, type PatronCaja } from './ritmoAudio';

// El botón «Azar», adentro y afuera: prende o apaga el azar de la caja (eso sí se guarda).
export function BotonAzar({ cfg, adentro, disabled, guardarCaja, bpmVivo }: { cfg: ConfigRitmo; adentro?: boolean; disabled?: boolean; guardarCaja: (patch: Partial<ConfigRitmo>) => void; bpmVivo?: number }) {
  const on = cfg.azar.activo;
  const nada = !cfg.azar.tempo && !cfg.azar.patrones;
  return (
    <button
      type="button"
      className={`cr_azar${on ? ' cr_azar_on' : ''}`}
      title={
        on
          ? tr('ritmo_azar_apagar', 'Azar encendido: el tempo, las filas y los patrones se sortean mientras suena (no se guarda nada). Clic para apagar')
          : nada
            ? tr('ritmo_azar_prender_vacio', 'Prender el azar (las probabilidades de filas y golpes; el tempo y los patrones se eligen en Opciones ▸ Azar)')
            : tr('ritmo_azar_prender', 'Prender el azar: el tempo, las filas y los patrones se sortean mientras suena')
      }
      disabled={disabled}
      onClick={() => guardarCaja({ azar: { ...cfg.azar, activo: !on } })}
    >
      <i className="bi bi-shuffle"></i>
      {adentro && <span> {tr('ritmo_azar_boton', 'Azar')}</span>}
      {on && bpmVivo !== undefined && cfg.azar.tempo && <span className="cr_azar_bpm"> {bpmVivo}</span>}
    </button>
  );
}

// La ventana de opciones del azar (Opciones ▸ Azar…).
export function PanelAzar({ cfg, disabled, guardarCaja }: { cfg: ConfigRitmo; disabled?: boolean; guardarCaja: (patch: Partial<ConfigRitmo>) => void }) {
  const az = cfg.azar;
  const poner = (patch: Partial<ConfigAzar>) => guardarCaja({ azar: { ...az, ...patch } });
  const ponerRep = (p: PatronCaja, i: 0 | 1, v: number) => {
    const rep: [number, number] = [...(p.rep || REP_DEFECTO)] as [number, number];
    rep[i] = v;
    if (rep[0] > rep[1]) rep[i === 0 ? 1 : 0] = v;
    guardarCaja({ patrones: cfg.patrones.map((x) => (x.id === p.id ? { ...x, rep } : x)) });
  };
  return (
    <div className="cr_dlg_cuerpo cr_opciones cr_opciones_azar">
      <label className="cr_campo">
        <input type="checkbox" checked={az.activo} disabled={disabled} onChange={(e) => poner({ activo: e.target.checked })} />
        <span>{tr('ritmo_azar_activo', 'Azar encendido')}</span>
      </label>
      <p className="cr_nota">
        {tr('ritmo_azar_nota', 'Solo cambia lo que suena: lo guardado no se toca y al parar vuelve todo a lo de siempre. Quienes escuchan juntos oyen lo mismo.')}
      </p>
      {/* (JP, 2026-10-07: «una sola configuración»): cuándo se sortea cada fila lo dice la fila
          (por vuelta, por patrón o por tiempo). Acá no hay «cada»: el tempo cambia al pasar a otro
          patrón, o cada 4 vueltas si no se pasa de uno a otro. */}
      <fieldset className="cr_grupo">
        <legend>
          <label>
            <input type="checkbox" checked={az.tempo} disabled={disabled} onChange={(e) => poner({ tempo: e.target.checked })} />
            <span>{tr('ritmo_azar_tempo', 'Tempo al azar')}</span>
          </label>
        </legend>
        <label className="cr_campo">
          <span>{tr('ritmo_azar_desde', 'Desde (bpm)')}</span>
          <CampoNumero flechas valor={az.bpmMin} min={20} max={300} disabled={disabled || !az.tempo} alCambiar={(v) => poner({ bpmMin: v, bpmMax: Math.max(v, az.bpmMax) })} />
        </label>
        <label className="cr_campo">
          <span>{tr('ritmo_azar_hasta', 'Hasta (bpm)')}</span>
          <CampoNumero flechas valor={az.bpmMax} min={20} max={300} disabled={disabled || !az.tempo} alCambiar={(v) => poner({ bpmMax: v, bpmMin: Math.min(v, az.bpmMin) })} />
        </label>
        <label className="cr_campo">
          <span>{tr('ritmo_azar_cambio', 'Cambio')}</span>
          <select value={az.deslizar ? 'deslizar' : 'salto'} disabled={disabled || !az.tempo} onChange={(e) => poner({ deslizar: e.target.value === 'deslizar' })}>
            <option value="salto">{tr('ritmo_azar_salto', 'De un salto')}</option>
            <option value="deslizar">{tr('ritmo_azar_deslizar', 'Deslizándose de a poco')}</option>
          </select>
        </label>
      </fieldset>
      <fieldset className="cr_grupo">
        <legend>
          <label>
            <input type="checkbox" checked={az.patrones} disabled={disabled} onChange={(e) => poner({ patrones: e.target.checked })} />
            <span>{tr('ritmo_azar_patrones', 'Pasar de un patrón a otro (modo PAT)')}</span>
          </label>
        </legend>
        <p className="cr_nota">{tr('ritmo_azar_patrones_nota', 'Cada patrón se repite entre estas vueltas, al azar, y pasa al que sigue.')}</p>
        {cfg.patrones.length < 2 ? (
          <p className="cr_nota">{tr('ritmo_azar_un_patron', 'Hace falta más de un patrón.')}</p>
        ) : (
          cfg.patrones.map((p) => {
            const [a, b] = p.rep || REP_DEFECTO;
            return (
              <div key={p.id} className="cr_campo cr_azar_rep">
                <span>{p.nombre}</span>
                <CampoNumero flechas valor={a} min={1} max={999} disabled={disabled || !az.patrones} titulo={tr('ritmo_azar_rep_min', 'Mínimo de vueltas')} alCambiar={(v) => ponerRep(p, 0, v)} />
                <span>–</span>
                <CampoNumero flechas valor={b} min={1} max={999} disabled={disabled || !az.patrones} titulo={tr('ritmo_azar_rep_max', 'Máximo de vueltas')} alCambiar={(v) => ponerRep(p, 1, v)} />
              </div>
            );
          })
        )}
      </fieldset>
      <p className="cr_nota">
        {tr('ritmo_azar_filas_nota', 'Cada fila tiene su probabilidad en su panel; cada golpe, con el botón derecho sobre el paso (100 → 75 → 50 → 25 %).')}
      </p>
    </div>
  );
}
