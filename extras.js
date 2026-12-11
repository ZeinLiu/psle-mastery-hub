/* Footer: who is signed in, one-time import from the old claude.ai hub, sign out. */
(function () {
  const foot = document.getElementById('hubfoot');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function draw() {
    const i = window.hubInfo && window.hubInfo();
    if (!i || !i.folderId) { setTimeout(draw, 1000); return; }
    foot.innerHTML = `<details class="kp" style="margin-top:28px"><summary style="cursor:pointer;font-weight:800">Account and data</summary>
      <p class="note">Signed in as ${esc(i.email)} · data in the private Drive folder “PSLE Mastery Hub data” (${i.files} files).</p>
      <p class="lab" style="margin-top:10px">Move data from the old claude.ai hub</p>
      <p class="hint">In the old hub, open Inventory and tap “Copy everything”. Paste it below, then tap Import. Do this once.</p>
      <textarea id="impt" style="width:100%;height:90px;border-radius:12px;border:1.5px solid var(--line);padding:8px;font:14px/1.4 Nunito,sans-serif;background:var(--card);color:var(--ink)" placeholder="Paste here"></textarea>
      <div class="err" id="impm"></div>
      <button class="btn" id="impb">Import</button>
      <button class="btn alt" id="sgo">Sign out</button></details>`;
    document.getElementById('sgo').onclick = () => window.hubSignOut();
    document.getElementById('impt').oninput = () => { document.getElementById('impm').textContent = ''; };
    document.getElementById('impb').onclick = async () => {
      const t = document.getElementById('impt').value.trim(), m = document.getElementById('impm');
      if (!t) { m.textContent = 'Paste the copied data first.'; return; }
      let ok = false; try { const o = JSON.parse(t); ok = !!(o && (o.collections || o.mine)); } catch (e) { }
      if (!ok) { m.textContent = 'That doesn’t look like the hub’s data. Copy it again from the old hub.'; return; }
      m.style.color = 'var(--mut)'; m.textContent = 'Importing… keep this page open.';
      try { const n = await window.hubImport(t); m.textContent = `Imported ${n} items. Reloading…`; setTimeout(() => location.reload(), 1200); }
      catch (e) { m.style.color = ''; m.textContent = 'Import failed: ' + (e.message || e); }
    };
  }
  draw();
})();
