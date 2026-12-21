import { ctx, set } from './core.js';
import { toast } from './ui.js';
import { getLang } from './i18n.js';
export const tr = (sv, en) => getLang() === 'sv' ? sv : en;

// Never overwrite a later edit or an event received from the widget.
export function reversible(next, message) {
  const before = ctx.state;
  set(next);
  const applied = ctx.state;
  toast(message(), () => {
    if (ctx.state !== applied) return toast(tr('En senare ändring har sparats.', 'A later change was saved.'));
    set(before);
  });
}
