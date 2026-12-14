/* Chess Essentials — the tab bar shared by the Learn pages. */
(() => {
  const TABS = [
    ['course.html', 'graduation-cap', 'Kurs'],
    ['coach.html', 'bot', 'Graj z trenerem'],
    ['puzzles.html', 'puzzle', 'Zadania'],
    ['insights.html', 'target', 'Co ćwiczyć'],
    ['analysis.html', 'chart-line', 'Analyzer']
  ];
  const here = location.pathname.split('/').pop() || '';
  for (const nav of document.querySelectorAll('[data-learnnav]')) {
    nav.className = 'learn-nav hidden md:flex items-center gap-1 ml-4';
    nav.innerHTML = TABS.map(([href, icon, label]) =>
      `<a href="${href}" class="learn-tab${href === here ? ' on' : ''}"${href === here ? ' aria-current="page"' : ''}><i data-lucide="${icon}"></i><span>${label}</span></a>`).join('');
  }
  const st = document.createElement('style');
  st.textContent = `.learn-tab{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:8px;font-size:13px;color:var(--color-fg-2,#bbb);text-decoration:none;white-space:nowrap}
.learn-tab svg{width:15px;height:15px}.learn-tab:hover{background:rgb(255 255 255 / .06);color:var(--color-fg-1,#eee)}
.learn-tab.on{background:rgb(255 255 255 / .09);color:var(--color-fg-1,#fff);font-weight:600}`;
  document.head.appendChild(st);
})();
