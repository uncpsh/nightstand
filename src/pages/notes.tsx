// 随手记：时间线 + 编辑 + 底部常驻输入框（带标签胶囊）
import { useState } from 'preact/hooks';
import { NOTE_TAGS } from '../data/constants';
import { deleteNote, notesOf, notesS, putNote, settingsS, updateUi } from '../data/store';
import type { ID, Note, NoteTag } from '../data/types';
import { fmtMD, isoClock, isoDate, nowISO } from '../lib/dates';
import { uid } from '../lib/util';
import { alertDialog, confirmDialog, openSheet, SheetHead } from '../ui/components';
import { Icon } from '../ui/icons';

export async function notePrivacyOnce() {
  if (settingsS.value.ui.notePrivacyShown) return;
  await updateUi({ notePrivacyShown: true });
  await alertDialog('写之前提醒一下', '随手记里不要写房号和订单号。之后要发小红书的内容，姓名、会员号也别写进来。');
}

export function TagChips({ value, onChange, size }: { value: NoteTag[]; onChange: (v: NoteTag[]) => void; size?: 'sm' }) {
  return (
    <div class="hscroll" style={{ padding: 0 }}>
      {NOTE_TAGS.map((t) => {
        const on = value.includes(t.id);
        return (
          <button class={'chip' + (size === 'sm' ? ' sm' : '') + (on ? ' on' : '')} onClick={() => onChange(on ? value.filter((x) => x !== t.id) : [...value, t.id])}>
            #{t.label}
          </button>
        );
      })}
    </div>
  );
}

function editNote(n: Note) {
  openSheet((close) => <NoteEdit note={n} close={close} />);
}
function NoteEdit({ note, close }: { note: Note; close: () => void }) {
  const [text, setText] = useState(note.text);
  const [tags, setTags] = useState<NoteTag[]>(note.tags);
  return (
    <>
      <SheetHead title={`${fmtMD(isoDate(note.at))} ${isoClock(note.at)}`} onClose={close} />
      <div class="sheet-body col gap-12">
        <textarea class="textarea" value={text} rows={5} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
        <TagChips value={tags} onChange={setTags} />
      </div>
      <div class="sheet-foot">
        <button class="icon-btn light" style={{ width: 52, height: 52 }} aria-label="删除" onClick={async () => {
          if (await confirmDialog({ title: '删除这条随手记？', ok: '删除', danger: true })) { await deleteNote(note.id); close(); }
        }}><Icon name="trash" /></button>
        <button class="btn flex1" disabled={!text.trim()} onClick={async () => { await putNote({ ...note, text: text.trim(), tags }); close(); }}>保存</button>
      </div>
    </>
  );
}

export function NotesTimeline({ stayId, emptyText }: { stayId: ID; emptyText?: string }) {
  void notesS.value;
  const list = notesOf(stayId);
  const multiDay = new Set(list.map((n) => isoDate(n.at))).size > 1;
  if (!list.length) return <div class="t-cap">{emptyText ?? '还没有随手记'}</div>;
  return (
    <div class="col">
      {list.map((n, i) => (
        <button class="row press" style={{ alignItems: 'flex-start', gap: 12, padding: '10px 0', textAlign: 'left', width: '100%' }} onClick={() => editNote(n)}>
          <div class="col" style={{ alignItems: 'center', width: 52, flex: '0 0 auto' }}>
            <span class="num t-cap-strong">{isoClock(n.at)}</span>
            {multiDay && <span class="t-cap" style={{ fontSize: 11 }}>{fmtMD(isoDate(n.at))}</span>}
          </div>
          <div class="flex1" style={{ borderLeft: '1px solid var(--line-strong)', paddingLeft: 12, paddingBottom: i < list.length - 1 ? 4 : 0 }}>
            <div style={{ whiteSpace: 'pre-wrap' }}>{n.text}</div>
            {n.tags.length > 0 && (
              <div class="row mt-8" style={{ gap: 6, flexWrap: 'wrap' }}>
                {n.tags.map((t) => <span class="tag light">#{NOTE_TAGS.find((x) => x.id === t)?.label}</span>)}
              </div>
            )}
          </div>
        </button>
      ))}
    </div>
  );
}

export async function addNote(stayId: ID, text: string, tags: NoteTag[]) {
  const at = nowISO();
  await putNote({ id: uid('n'), stayId, at, text, tags, createdAt: at, updatedAt: at });
}

/** 底部常驻胶囊输入框（系统键盘自带语音输入） */
export function NoteComposer({ stayId }: { stayId: ID }) {
  const [text, setText] = useState('');
  const [tags, setTags] = useState<NoteTag[]>([]);
  const send = async () => {
    const t = text.trim();
    if (!t) return;
    await addNote(stayId, t, tags);
    setText('');
    setTags([]);
  };
  return (
    <div class="col gap-8">
      <TagChips value={tags} onChange={setTags} size="sm" />
      <div class="row" style={{ gap: 8 }}>
        <div class="search" style={{ height: 52 }}>
          <input data-draft value={text} placeholder="随手记一句，比如：前台说升到江景套房" enterKeyHint="send"
            onFocus={notePrivacyOnce}
            onInput={(e) => setText((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } }} />
        </div>
        <button class="icon-btn" style={{ width: 52, height: 52 }} disabled={!text.trim()} onClick={send} aria-label="发送"><Icon name="send" /></button>
      </div>
    </div>
  );
}

export function addNoteSheet(stayId: ID) {
  openSheet((close) => <AddNote stayId={stayId} close={close} />);
}
function AddNote({ stayId, close }: { stayId: ID; close: () => void }) {
  const [text, setText] = useState('');
  const [tags, setTags] = useState<NoteTag[]>([]);
  return (
    <>
      <SheetHead title="补充一条随手记" onClose={close} />
      <div class="sheet-body col gap-12">
        <textarea class="textarea" value={text} rows={4} placeholder="写点什么" onFocus={notePrivacyOnce} onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
        <TagChips value={tags} onChange={setTags} />
      </div>
      <div class="sheet-foot"><button class="btn block" disabled={!text.trim()} onClick={async () => { await addNote(stayId, text.trim(), tags); close(); }}>保存</button></div>
    </>
  );
}
