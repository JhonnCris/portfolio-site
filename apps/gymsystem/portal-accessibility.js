// Keep overflow reachable by keyboard as tables populate and the viewport changes.
(() => {
    const syncRegion = region => {
        if (region.scrollWidth > region.clientWidth || region.scrollHeight > region.clientHeight) {
            region.tabIndex = 0;
        } else {
            region.removeAttribute('tabindex');
        }
    };
    const observer = new ResizeObserver(entries => {
        for (const {target} of entries) {
            const region = target.closest('.table-wrap');
            if (region) syncRegion(region);
        }
    });
    document.querySelectorAll('.table-wrap').forEach(region => {
        syncRegion(region);
        observer.observe(region);
        const table = region.querySelector('table');
        if (table) observer.observe(table);
    });
    // Laravel renders inactive previous and next links as unnamed generic spans.
    document.querySelectorAll('nav span[aria-disabled="true"][aria-label]').forEach(el => {
        el.setAttribute('role', 'link');
    });
})();

(() => {
    const button = document.querySelector('.sidebar-toggle-btn');
    if (!button) return;
    const mobile = matchMedia('(max-width: 900px)');
    function collapse(closed) {
        const drawer = mobile.matches && !closed;
        document.body.classList.toggle('drawer-open', drawer);
        document.querySelector('main').inert = drawer;
        document.body.classList.toggle('sidebar-collapsed', !mobile.matches && closed);
        document.body.classList.toggle('mobile-closed', mobile.matches && closed);
        button.setAttribute('aria-expanded', String(!closed));
        button.title = closed ? 'Open sidebar' : 'Collapse sidebar';
        button.setAttribute('aria-label', button.title);
    }
    const sync = () => collapse(mobile.matches || window.frameElement?.sidebarClosed === true);
    sync();
    mobile.addEventListener('change', sync);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && document.body.classList.contains('drawer-open')) {
            collapse(true);
            button.focus();
        }
    });
    document.addEventListener('click', event => {
        if (document.body.classList.contains('drawer-open') && !event.target.closest('aside')) collapse(true);
    });
    button.addEventListener('click', () => {
        const closed = button.getAttribute('aria-expanded') === 'true';
        collapse(closed);
        if (!mobile.matches && window.frameElement) window.frameElement.sidebarClosed = closed;
    });
})();

document.addEventListener('submit', event => {
    const message = event.submitter?.dataset.confirm;
    if (message && !window.confirm(message)) event.preventDefault();
});

document.querySelectorAll('[data-refund-decision]').forEach(button => {
    const select = button.form.elements.namedItem('status');
    const actions = {
        Approved: ['Approve refund', 'Approve this request for a separate payout review?'],
        Succeeded: ['Record manual payout', 'Confirm that funds were already paid and the settlement reference is correct.'],
        Failed: ['Decline refund', 'Decline the refund and release any reserved sessions?'],
        Cancelled: ['Cancel refund', 'Cancel the refund request and release any reserved sessions?'],
    };
    function syncDecision() {
        const action = actions[select.value];
        button.textContent = action?.[0] ?? 'Save refund decision';
        button.dataset.confirm = action?.[1] ?? '';
        button.dataset.danger = String(['Failed','Cancelled'].includes(select.value));
    }
    select.addEventListener('change', syncDecision);
    syncDecision();
});

// Keep the real column headers for assistive technology and mirror them on narrow rows.
document.querySelectorAll('main .table-wrap table:not(.stacked-records)').forEach(table => {
    const headers = table.tHead?.rows[0]?.cells;
    if (!headers || headers.length < 2) return;
    const labels = Array.from(headers, cell => cell.textContent.trim());
    function labelRows() {
        for (const row of table.rows) {
            if (row.parentElement === table.tHead || row.cells.length !== labels.length) continue;
            Array.from(row.cells).forEach((cell, i) => {
                if (cell.dataset.label !== labels[i]) cell.dataset.label = labels[i];
            });
        }
    }
    labelRows();
    table.classList.add('record-table');
    new MutationObserver(labelRows).observe(table, { childList: true, subtree: true });
});
