// §5.14 设置
import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { clearAll, deleteSampleData, recalcAllFx, settingsS, staysS, updateSettings } from '../data/store';
import { CURRENCIES, CUR_NAME, GROUPS, STAGES, STATUS_OPTIONS } from '../data/constants';
import { BUILTIN_HOLIDAYS } from '../data/holidays';
import type { Benefit, Currency, Group, HolidayRange, StageId } from '../data/types';
import { relTime, localToday } from '../lib/dates';
import { uid } from '../lib/util';
import { Collapse, confirmDialog, NumInput, openSheet, Opts, SheetHead, TextInput, Toggle, ToggleRow, toast } from '../ui/components';
import { Icon } from '../ui/icons';
import { LargeTitle } from '../ui/LargeTitle';
import { applyRestore, exportCSV, readBackupFile, runBackup, storageUsage } from './backupActions';

function Sec({ title, children, sub }: { title: string; children: ComponentChildren; sub?: string }) {
  return (
    <div class="mt-24">
      <div class="px mb-8"><div class="t-cap-strong" style={{ color: 'var(--text2)' }}>{title}</div>{sub && <div class="t-cap">{sub}</div>}</div>
      <div class="card" style={{ padding: '4px 20px', margin: '0 var(--pad)' }}>{children}</div>
    </div>
  );
}

function BenefitList({ group }: { group: 'hyatt' | 'hilton' }) {
  const list = settingsS.value.benefits[group];
  const setList = (l: Benefit[]) => updateSettings((s) => ({ ...s, benefits: { ...s.benefits, [group]: l } }));
  return (
    <div class="col gap-8" style={{ padding: '8px 0 12px' }}>
      {list.map((b, i) => (
        <div class="row gap-8">
          <div class="flex1"><TextInput value={b.name} onInput={(v) => setList(list.map((x, j) => (j === i ? { ...x, name: v } : x)))} /></div>
          <div style={{ width: 92 }}><NumInput value={b.value} onChange={(v) => setList(list.map((x, j) => (j === i ? { ...x, value: v ?? 0 } : x)))} /></div>
          <button class="icon-btn plain" aria-label="删除" onClick={() => setList(list.filter((_, j) => j !== i))}><Icon name="minus" /></button>
        </div>
      ))}
      <div class="t-cap">估值单位：美元。名字里带「早餐」的那项按 人数 × 晚数 计算。</div>
      <button class="link-btn" onClick={() => setList([...list, { id: uid('b'), name: '', value: 0 }])}><Icon name="plus" size={18} />添加一项</button>
    </div>
  );
}

function restoreFlow() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,.zip,application/json,application/zip';
  input.onchange = async () => {
    const f = input.files?.[0];
    if (!f) return;
    try {
      const { data, photoData } = await readBackupFile(f);
      const mode = await openSheet<'overwrite' | 'merge'>((close) => (
        <>
          <SheetHead title="恢复备份" onClose={() => close()} />
          <div class="sheet-body col gap-12">
            <div class="t-cap">备份里有 {data.stays.length} 条入住、{data.hotels.length} 家酒店、{photoData.length} 张照片（{data.exportedAt.slice(0, 10)} 导出）。</div>
            <button class="btn block" onClick={() => close('merge')}>合并（同一条记录保留较新的）</button>
            <button class="btn secondary block" onClick={() => close('overwrite')}>覆盖全部</button>
          </div>
        </>
      ));
      if (!mode) return;
      if (mode === 'overwrite' && !(await confirmDialog({ title: '覆盖全部数据？', message: '现在 App 里的记录会被备份里的内容替换。', ok: '覆盖' }))) return;
      await applyRestore(data, photoData, mode);
      toast('恢复完成');
    } catch (e: any) {
      toast(e?.message || '读取备份失败');
    }
  };
  input.click();
}

function clearAllFlow() {
  openSheet((close) => <ClearAll close={close} />);
}
function ClearAll({ close }: { close: () => void }) {
  const [v, setV] = useState('');
  return (
    <>
      <SheetHead title="清空全部数据" onClose={close} />
      <div class="sheet-body col gap-12">
        <div class="t-cap">所有酒店、入住、照片和随手记都会被删除，不能恢复。建议先做一次完整备份。输入「删除」两个字确认。</div>
        <TextInput value={v} onInput={setV} placeholder="删除" autoFocus />
      </div>
      <div class="sheet-foot">
        <button class="btn secondary" onClick={close}>取消</button>
        <button class="btn danger flex1" disabled={v.trim() !== '删除'} onClick={async () => { await clearAll(); close(); toast('已清空'); }}>清空</button>
      </div>
    </>
  );
}

function addHoliday() {
  openSheet((close) => <HolidayAdd close={close} />);
}
function HolidayAdd({ close }: { close: () => void }) {
  const [h, setH] = useState<HolidayRange>({ id: uid('hd'), name: '', start: localToday(), end: localToday() });
  return (
    <>
      <SheetHead title="添加节假日" onClose={close} />
      <div class="sheet-body col gap-12">
        <TextInput value={h.name} onInput={(v) => setH({ ...h, name: v })} placeholder="名称，例如：春假" autoFocus />
        <input class="input" type="date" value={h.start} onInput={(e) => setH({ ...h, start: (e.target as HTMLInputElement).value })} />
        <input class="input" type="date" value={h.end} onInput={(e) => setH({ ...h, end: (e.target as HTMLInputElement).value })} />
      </div>
      <div class="sheet-foot"><button class="btn block" disabled={!h.name.trim() || !h.start || h.end < h.start} onClick={async () => {
        await updateSettings((s) => ({ ...s, holidaysCustom: [...s.holidaysCustom, h] }));
        close();
      }}>添加</button></div>
    </>
  );
}

function addChecklistTemplate() {
  openSheet((close) => <ChecklistAdd close={close} />);
}
function ChecklistAdd({ close }: { close: () => void }) {
  const [label, setLabel] = useState('');
  const [stage, setStage] = useState<StageId>('room');
  return (
    <>
      <SheetHead title="以后每次都加" onClose={close} />
      <div class="sheet-body col gap-12">
        <TextInput value={label} onInput={setLabel} placeholder="清单项" autoFocus />
        <Opts options={STAGES} value={stage} allowNone={false} onChange={setStage} />
      </div>
      <div class="sheet-foot"><button class="btn block" disabled={!label.trim()} onClick={async () => {
        await updateSettings((s) => ({ ...s, checklistCustom: [...s.checklistCustom, { id: uid('c'), stage, label: label.trim() }] }));
        close();
      }}>添加</button></div>
    </>
  );
}

export function Settings() {
  const s = settingsS.value;
  const [usage, setUsage] = useState('—');
  useEffect(() => { storageUsage().then(setUsage); }, [s.lastBackupAt]);
  const hasSample = Object.values(staysS.value).some((x) => x.sample);
  const setFx = (c: Currency, k: 'usd' | 'cny', v: number | null) =>
    updateSettings((x) => ({ ...x, fx: { ...x.fx, [c]: { ...x.fx[c], [k]: v ?? 0 } } }));
  const setStatus = (g: Group, v: string) => updateSettings((x) => ({ ...x, status: { ...x.status, [g]: v } }));

  return (
    <div class="page">
      <div class="page-head"><LargeTitle title="设置" /></div>

      <Sec title="账号">
        <div class="list-row"><span class="flex1">账号名</span>
          <div style={{ width: '55%' }}><TextInput value={s.accountName} onInput={(v) => updateSettings({ accountName: v })} placeholder="结果卡右下角显示" /></div>
        </div>
      </Sec>

      <Sec title="会员身份" sub="新记录会自动带出；改了只影响以后的记录">
        {(['hyatt', 'hilton'] as Group[]).map((g) => (
          <div class="col gap-8" style={{ padding: '12px 0' }}>
            <span>{GROUPS.find((x) => x.id === g)!.label}</span>
            <Opts options={STATUS_OPTIONS[g].map((o) => ({ id: o.key, label: o.label }))} value={s.status[g]} allowNone={false} onChange={(v) => setStatus(g, v)} />
          </div>
        ))}
        <Collapse head={<span class="t-cap">其他集团</span>}>
          {(['marriott', 'ihg', 'accor'] as Group[]).map((g) => (
            <div class="col gap-8" style={{ padding: '8px 0 12px' }}>
              <span>{GROUPS.find((x) => x.id === g)!.label}</span>
              <Opts options={STATUS_OPTIONS[g].map((o) => ({ id: o.key, label: o.label }))} value={s.status[g]} allowNone={false} onChange={(v) => setStatus(g, v)} />
            </div>
          ))}
        </Collapse>
      </Sec>

      <Sec title="金额">
        <div class="list-row"><span class="flex1">统计显示币种</span>
          <div class="seg" style={{ width: 160 }}>
            <button class={s.displayCurrency === 'USD' ? 'on' : ''} onClick={() => updateSettings({ displayCurrency: 'USD' })}>美元</button>
            <button class={s.displayCurrency === 'CNY' ? 'on' : ''} onClick={() => updateSettings({ displayCurrency: 'CNY' })}>人民币</button>
          </div>
        </div>
        <div class="list-row"><span class="flex1">凯悦积分估值（美分/分）</span><div style={{ width: 100 }}><NumInput value={s.pointValue.hyatt} onChange={(v) => updateSettings({ pointValue: { ...s.pointValue, hyatt: v ?? 0 } })} /></div></div>
        <div class="list-row"><span class="flex1">希尔顿积分估值（美分/分）</span><div style={{ width: 100 }}><NumInput value={s.pointValue.hilton} onChange={(v) => updateSettings({ pointValue: { ...s.pointValue, hilton: v ?? 0 } })} /></div></div>
        <ToggleRow label="结果卡显示积分折合价" checked={s.showPointsValueOnCard} onChange={(v) => updateSettings({ showPointsValueOnCard: v })} />
      </Sec>

      <Sec title="汇率表" sub="1 单位外币 = 多少美元 / 多少人民币。只影响以后新存的记录">
        <Collapse head={<span>展开编辑 {CURRENCIES.length} 种货币</span>}>
          {CURRENCIES.map((c) => (
            <div class="row gap-8" style={{ padding: '6px 0' }}>
              <span style={{ width: 64 }} class="num">{c}<div class="t-cap" style={{ fontSize: 11 }}>{CUR_NAME[c]}</div></span>
              <div class="flex1"><NumInput value={s.fx[c].usd} onChange={(v) => setFx(c, 'usd', v)} placeholder="对美元" /></div>
              <div class="flex1"><NumInput value={s.fx[c].cny} onChange={(v) => setFx(c, 'cny', v)} placeholder="对人民币" /></div>
            </div>
          ))}
          <div class="t-cap" style={{ padding: '4px 0 8px' }}>左列：对美元；右列：对人民币。预填的是近似汇率，请按实际修改。</div>
        </Collapse>
        <div class="list-row">
          <span class="flex1">用当前汇率重算全部记录</span>
          <button class="btn small secondary" onClick={async () => {
            if (await confirmDialog({ title: '重算全部？', message: '所有旧记录的汇率快照都会换成现在设置里的汇率，金额会跟着变。', ok: '重算' })) {
              await recalcAllFx();
              toast('已重算');
            }
          }}>重算全部</button>
        </div>
      </Sec>

      <Sec title="权益模板">
        <Collapse head={<span>凯悦（{s.benefits.hyatt.length} 项）</span>}><BenefitList group="hyatt" /></Collapse>
        <div class="hairline" />
        <Collapse head={<span>希尔顿（{s.benefits.hilton.length} 项）</span>}><BenefitList group="hilton" /></Collapse>
      </Sec>

      <Sec title="统计口径">
        <ToggleRow label="补档过的酒店再住时计入挑战编号" checked={s.backfillCountsForNumber} onChange={(v) => updateSettings({ backfillCountsForNumber: v })} />
        <ToggleRow label="升级和花费统计包含补档" checked={s.statsIncludeBackfill} onChange={(v) => updateSettings({ statsIncludeBackfill: v })} />
        <ToggleRow label="升级和花费统计包含合作" checked={s.statsIncludeCollab} onChange={(v) => updateSettings({ statsIncludeCollab: v })} />
      </Sec>

      <Sec title="节假日" sub="入住期间有一晚落在这些日子里，就算节假日">
        <Collapse head={<span>内置节假日（{BUILTIN_HOLIDAYS.length - s.holidaysBuiltinOff.length} 个开启）</span>}>
          {BUILTIN_HOLIDAYS.map((h) => (
            <div class="list-row">
              <span class="flex1">{h.name} <span class="t-cap">{h.country === 'US' ? '美国' : '中国'}</span></span>
              <Toggle checked={!s.holidaysBuiltinOff.includes(h.key)} onChange={(on) => updateSettings((x) => ({
                ...x, holidaysBuiltinOff: on ? x.holidaysBuiltinOff.filter((k) => k !== h.key) : [...x.holidaysBuiltinOff, h.key],
              }))} />
            </div>
          ))}
        </Collapse>
        {s.holidaysCustom.map((h) => (
          <div class="list-row">
            <div class="flex1"><div>{h.name}</div><div class="t-cap num">{h.start} – {h.end}</div></div>
            <button class="icon-btn plain" aria-label="删除" onClick={() => updateSettings((x) => ({ ...x, holidaysCustom: x.holidaysCustom.filter((y) => y.id !== h.id) }))}><Icon name="minus" /></button>
          </div>
        ))}
        <div class="list-row"><button class="link-btn" onClick={addHoliday}><Icon name="plus" size={18} />添加节假日</button></div>
      </Sec>

      <Sec title="拍摄清单模板" sub="「以后每次都加」的自定义项">
        {s.checklistCustom.length === 0 && <div class="list-row t-cap">还没有</div>}
        {s.checklistCustom.map((c) => (
          <div class="list-row">
            <div class="flex1"><div>{c.label}</div><div class="t-cap">{STAGES.find((x) => x.id === c.stage)?.label}</div></div>
            <button class="icon-btn plain" aria-label="删除" onClick={() => updateSettings((x) => ({ ...x, checklistCustom: x.checklistCustom.filter((y) => y.id !== c.id) }))}><Icon name="minus" /></button>
          </div>
        ))}
        <div class="list-row"><button class="link-btn" onClick={addChecklistTemplate}><Icon name="plus" size={18} />添加</button></div>
      </Sec>

      <Sec title="数据" sub={`上次备份：${relTime(s.lastBackupAt)} · 已用存储空间：${usage}`}>
        <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => runBackup('quick')}>
          <Icon name="file" /><div class="flex1"><div>快速备份</div><div class="t-cap">全部文字数据（JSON），不含照片，文件小</div></div><Icon name="right" />
        </button>
        <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={() => runBackup('full')}>
          <Icon name="archive" /><div class="flex1"><div>完整备份</div><div class="t-cap">数据 + 照片，一个压缩包</div></div><Icon name="right" />
        </button>
        <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={restoreFlow}>
          <Icon name="upload" /><div class="flex1"><div>恢复</div><div class="t-cap">导入备份文件，可以覆盖全部或合并</div></div><Icon name="right" />
        </button>
        <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={exportCSV}>
          <Icon name="download" /><div class="flex1"><div>导出 CSV</div><div class="t-cap">每条入住一行，Excel 打开中文不乱码</div></div><Icon name="right" />
        </button>
        <div class="t-cap" style={{ padding: '8px 0 12px' }}>备份通过系统分享面板保存，选「存储到文件」就能放进「文件」或 iCloud。</div>
      </Sec>

      <Sec title="危险操作">
        {hasSample && (
          <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={async () => {
            if (await confirmDialog({ title: '删除示例数据？', ok: '删除', danger: true })) { await deleteSampleData(); toast('示例数据已删除'); }
          }}>
            <Icon name="trash" /><span class="flex1">删除示例数据</span>
          </button>
        )}
        <button class="list-row press" style={{ width: '100%', textAlign: 'left' }} onClick={clearAllFlow}>
          <Icon name="trash" /><span class="flex1">清空全部数据</span>
        </button>
      </Sec>

      <div class="t-cap px mt-24" style={{ textAlign: 'center' }}>Nightstand · 版本 {__BUILD__} · 数据版本 {s.dataVersion}<br />所有数据只存在这台手机上</div>
    </div>
  );
}
