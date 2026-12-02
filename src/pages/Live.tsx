// §5.7 入住中
import { useState } from 'preact/hooks';
import { CHECKLIST, STAGES } from '../data/constants';
import { D, hotelsS, putStay, settingsS, staysS, todayS, updateSettings, withQuick } from '../data/store';
import { hotelDisplayName } from '../data/match';
import { nightIndex, stayNights } from '../data/logic';
import type { ChecklistItem, ID, QuickUpgrade, StageId } from '../data/types';
import { uid } from '../lib/util';
import { Collapse, confirmDialog, Empty, Opts, SheetHead, TextInput, openSheet, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { PhotoGrid } from '../ui/photo';
import { back, nav } from '../ui/router';
import { NoteComposer, NotesTimeline } from './notes';
import { runCheckoutFlow } from './flows';

export function checklistFor(stayId: ID): ChecklistItem[] {
  const s = staysS.value[stayId];
  return [...CHECKLIST, ...settingsS.value.checklistCustom, ...(s?.customChecklist ?? [])];
}

function addCustomItem(stayId: ID) {
  openSheet((close) => <CustomItem stayId={stayId} close={close} />);
}
function CustomItem({ stayId, close }: { stayId: ID; close: () => void }) {
  const [label, setLabel] = useState('');
  const [stage, setStage] = useState<StageId>('room');
  const [scope, setScope] = useState<'once' | 'always'>('once');
  const save = async () => {
    const item: ChecklistItem = { id: uid('c'), stage, label: label.trim() };
    if (scope === 'always') await updateSettings((s) => ({ ...s, checklistCustom: [...s.checklistCustom, item] }));
    else {
      const s = staysS.value[stayId];
      await putStay({ ...s, customChecklist: [...s.customChecklist, item] });
    }
    close();
  };
  return (
    <>
      <SheetHead title="新增清单项" onClose={close} />
      <div class="sheet-body col gap-16">
        <TextInput value={label} onInput={setLabel} placeholder="要拍或要做的事" autoFocus />
        <div class="field"><span class="field-label">放在哪个阶段</span><Opts options={STAGES} value={stage} allowNone={false} onChange={setStage} /></div>
        <div class="seg">
          <button class={scope === 'once' ? 'on' : ''} onClick={() => setScope('once')}>只加到这次</button>
          <button class={scope === 'always' ? 'on' : ''} onClick={() => setScope('always')}>以后每次都加</button>
        </div>
      </div>
      <div class="sheet-foot"><button class="btn block" disabled={!label.trim()} onClick={save}>添加</button></div>
    </>
  );
}

export function Live({ id }: { id: ID }) {
  const d = D.value;
  const today = todayS.value;
  const s = staysS.value[id];
  if (!s || !hotelsS.value[s.hotelId]) return <div class="page no-nav"><Empty title="这条记录不存在" /></div>;
  const h = hotelsS.value[s.hotelId];
  const st = d.status[s.id];
  const others = d.active;
  const items = checklistFor(s.id);

  const quick = async (q: QuickUpgrade) => {
    const next = s.quickUpgrade === q ? null : q;
    await putStay(withQuick(s, next));
    if (next === 'upgraded') toast('已记为已升级，退房时再细分升到什么');
  };
  const checkout = async () => {
    if (!(await confirmDialog({ title: '办理退房？', message: '这次入住会变成已完成，然后进入退房流程。', ok: '办理退房' }))) return;
    await putStay({ ...s, checkedOut: true });
    nav(`/stay/${s.id}`, { replace: true });
    setTimeout(() => runCheckoutFlow(s.id), 250);
  };

  return (
    <div class="page no-nav" style={{ paddingBottom: 'calc(170px + var(--sab))' }}>
      <div class="page-head">
        <div class="row-between">
          <button class="icon-btn light" onClick={() => back()} aria-label="返回"><Icon name="left" /></button>
          <button class="link-btn t-cap" onClick={() => nav(`/stay/${s.id}`)}>详情</button>
        </div>
        {others.length > 1 && (
          <div class="hscroll mt-16" style={{ padding: 0 }}>
            {others.map((o) => (
              <button class={'chip' + (o.id === s.id ? ' on' : '')} onClick={() => nav(`/stay/${o.id}/live`, { replace: true })}>
                {hotelDisplayName(hotelsS.value[o.hotelId])}
              </button>
            ))}
          </div>
        )}
        <div class="t-large mt-16">{hotelDisplayName(h)}</div>
        <div class="t-cap mt-8 num">
          {st === 'active' ? `入住中 · 第${nightIndex(s, today)}/${Math.max(1, stayNights(s))}晚` : st === 'upcoming' ? '还没到入住日' : '这次入住已经结束'} · {h.cityName}
        </div>
      </div>

      <div class="px col gap-16 mt-8">
        <div class="card card-pad">
          <div class="field-label mb-8">升级了吗</div>
          <div class="row" style={{ gap: 8 }}>
            {([['upgraded', 'check', '已升级'], ['minor', 'up', '小升级'], ['none', 'x', '没升级']] as const).map(([q, icon, label]) => (
              <button class={'btn flex1' + (s.quickUpgrade === q ? '' : ' secondary')} style={{ height: 56, padding: '0 8px', gap: 6 }} onClick={() => quick(q)}>
                <Icon name={icon} size={18} stroke={2} />{label}
              </button>
            ))}
          </div>
        </div>

        <div class="card card-pad">
          <div class="row-between"><div class="t-title">拍摄清单</div>
            <span class="t-cap num">{items.filter((x) => s.checklist[x.id]).length}/{items.length}</span>
          </div>
          {STAGES.map((stg) => {
            const list = items.filter((x) => x.stage === stg.id);
            if (!list.length) return null;
            const done = list.filter((x) => s.checklist[x.id]).length;
            return (
              <div class="hairline">
                <Collapse head={<div class="row-between" style={{ paddingRight: 8 }}><span style={{ fontWeight: 600 }}>{stg.label}</span><span class="t-cap num">{done}/{list.length}</span></div>}
                  open={stg.id === 'arrive' || stg.id === 'room'}>
                  {list.map((it) => {
                    const on = !!s.checklist[it.id];
                    return (
                      <button class={'check-item' + (on ? ' on' : '')} onClick={() => putStay({ ...s, checklist: { ...s.checklist, [it.id]: !on } })}>
                        <span class="check-box">{on && <Icon name="check" size={16} stroke={2} />}</span>
                        <div class="flex1">
                          <div class="check-label">{it.label}</div>
                          {it.hint && <div class="t-cap">{it.hint}</div>}
                        </div>
                      </button>
                    );
                  })}
                </Collapse>
              </div>
            );
          })}
          <button class="link-btn mt-8" onClick={() => addCustomItem(s.id)}><Icon name="plus" size={18} />自定义项</button>
        </div>

        <div class="card card-pad">
          <div class="row-between mb-8"><div class="t-title">照片</div><span class="t-cap">建议用手机自带相机拍</span></div>
          <PhotoGrid stayId={s.id} />
        </div>

        <div class="card card-pad">
          <div class="t-title mb-8">随手记</div>
          <NotesTimeline stayId={s.id} emptyText="在下面输入框里随手记，发送后自动记下时间" />
        </div>

        {st === 'active' && <button class="btn secondary block" onClick={checkout}><Icon name="door" size={20} />办理退房</button>}
      </div>

      <div class="sticky-foot solid" style={{ borderTop: '0.5px solid var(--line)' }}>
        <NoteComposer stayId={s.id} />
      </div>
    </div>
  );
}
