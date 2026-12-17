(function () {
  'use strict';

  const logic = window.SubRadarDateLogic;
  const STORAGE_KEY = 'subradar.items.v1';
  const TYPE_LABELS = {
    subscription: 'サブスク',
    credit: 'クレジット',
    other: 'その他',
  };
  const CYCLE_LABELS = {
    monthly: '月額',
    yearly: '年額',
    once: '一回限り',
  };
  const STATUS_LABELS = {
    active: '有効',
    cancelled: '解約予定',
    ended: '終了',
  };
  const GROUPS = [
    { id: 'expired', label: '期限切れ' },
    { id: 'within7', label: '7日以内' },
    { id: 'within30', label: '30日以内' },
    { id: 'later', label: 'それ以外' },
  ];

  const form = document.getElementById('item-form');
  const entryPanel = document.getElementById('entry-panel');
  const entrySummary = document.getElementById('entry-summary');
  const formTitle = document.getElementById('form-title');
  const submitButton = document.getElementById('submit-button');
  const cancelButton = document.getElementById('cancel-button');
  const sampleButton = document.getElementById('sample-button');
  const exportButton = document.getElementById('export-button');
  const importButton = document.getElementById('import-button');
  const importFile = document.getElementById('import-file');
  const emptyState = document.getElementById('empty-state');
  const groupsContainer = document.getElementById('groups');
  const statusBox = document.getElementById('status');
  const listHeading = document.getElementById('list-heading');
  const deleteDialog = document.getElementById('delete-dialog');
  const deleteMessage = document.getElementById('delete-message');
  const validationAnnouncer = document.getElementById('validation-announcer');

  const inputs = {
    id: document.getElementById('item-id'),
    name: document.getElementById('item-name'),
    type: document.getElementById('item-type'),
    status: document.getElementById('item-status'),
    amount: document.getElementById('item-amount'),
    currency: document.getElementById('item-currency'),
    cycle: document.getElementById('item-cycle'),
    dueDate: document.getElementById('item-due-date'),
    memo: document.getElementById('item-memo'),
  };

  let items = loadItems();
  let pendingDeleteId = null;

  function createId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function normalizeItem(value) {
    if (!value || typeof value !== 'object') return null;
    const name = typeof value.name === 'string' ? value.name.trim() : '';
    const amount = Number(value.amount);
    const dueDate = typeof value.dueDate === 'string' ? value.dueDate : '';
    if (!name || !Number.isFinite(amount) || amount < 0 || !logic.isValidDateString(dueDate)) return null;
    if (!Object.hasOwn(TYPE_LABELS, value.type)) return null;
    if (!Object.hasOwn(CYCLE_LABELS, value.cycle)) return null;
    if (!Object.hasOwn(STATUS_LABELS, value.status)) return null;
    if (!['JPY', 'USD'].includes(value.currency)) return null;

    return {
      id: typeof value.id === 'string' && value.id ? value.id : createId(),
      name: name.slice(0, 80),
      type: value.type,
      amount,
      currency: value.currency,
      cycle: value.cycle,
      dueDate,
      memo: typeof value.memo === 'string' ? value.memo.slice(0, 500) : '',
      status: value.status,
    };
  }

  function loadItems() {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      const list = Array.isArray(parsed) ? parsed : parsed.items;
      if (!Array.isArray(list)) throw new Error('items is not an array');
      return list.map(normalizeItem).filter(Boolean);
    } catch (error) {
      showStatus('保存データを読み込めませんでした。データは変更されていません。', true);
      return [];
    }
  }

  function saveItems() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, items }));
      return true;
    } catch (error) {
      showStatus('ブラウザへの保存に失敗しました。', true);
      return false;
    }
  }

  function showStatus(message, isError = false) {
    statusBox.textContent = message;
    statusBox.classList.toggle('error', isError);
  }

  function formatMoney(amount, currency) {
    return new Intl.NumberFormat('ja-JP', {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'JPY' ? 0 : 2,
    }).format(amount);
  }

  function daysLabel(days) {
    if (days < 0) return `期限切れ（${Math.abs(days)}日前）`;
    if (days === 0) return '今日';
    return `あと${days}日`;
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function sampleItems() {
    const today = logic.todayString();
    return [
      {
        id: createId(),
        name: '音楽配信プラン',
        type: 'subscription',
        amount: 980,
        currency: 'JPY',
        cycle: 'monthly',
        dueDate: logic.addDays(today, 3),
        memo: '家族プラン',
        status: 'active',
      },
      {
        id: createId(),
        name: 'クラウドストレージ',
        type: 'subscription',
        amount: 12000,
        currency: 'JPY',
        cycle: 'yearly',
        dueDate: logic.addDays(today, 18),
        memo: '',
        status: 'active',
      },
      {
        id: createId(),
        name: '海外ソフトウェア',
        type: 'subscription',
        amount: 12,
        currency: 'USD',
        cycle: 'monthly',
        dueDate: logic.addDays(today, 42),
        memo: '為替で金額が変わる場合あり',
        status: 'cancelled',
      },
      {
        id: createId(),
        name: 'キャンペーンクレジット',
        type: 'credit',
        amount: 3000,
        currency: 'JPY',
        cycle: 'once',
        dueDate: logic.addDays(today, 6),
        memo: '失効前に使い切る',
        status: 'active',
      },
      {
        id: createId(),
        name: '旧ポイントクレジット',
        type: 'credit',
        amount: 1500,
        currency: 'JPY',
        cycle: 'once',
        dueDate: logic.addDays(today, -4),
        memo: '',
        status: 'ended',
      },
    ];
  }

  function readFormItem() {
    return normalizeItem({
      id: inputs.id.value || createId(),
      name: inputs.name.value,
      type: inputs.type.value,
      amount: Number(inputs.amount.value),
      currency: inputs.currency.value,
      cycle: inputs.cycle.value,
      dueDate: inputs.dueDate.value,
      memo: inputs.memo.value,
      status: inputs.status.value,
    });
  }

  function resetForm() {
    form.reset();
    inputs.id.value = '';
    inputs.type.value = 'subscription';
    inputs.status.value = 'active';
    inputs.currency.value = 'JPY';
    inputs.cycle.value = 'monthly';
    formTitle.textContent = '項目を追加';
    entrySummary.textContent = '項目を追加';
    submitButton.textContent = '保存';
    cancelButton.textContent = '入力をクリア';
  }

  function startEdit(id) {
    const item = items.find((candidate) => candidate.id === id);
    if (!item) return;
    inputs.id.value = item.id;
    inputs.name.value = item.name;
    inputs.type.value = item.type;
    inputs.status.value = item.status;
    inputs.amount.value = item.amount;
    inputs.currency.value = item.currency;
    inputs.cycle.value = item.cycle;
    inputs.dueDate.value = item.dueDate;
    inputs.memo.value = item.memo;
    formTitle.textContent = '項目を編集';
    entrySummary.textContent = '項目を編集';
    submitButton.textContent = '変更を保存';
    cancelButton.textContent = '編集をやめる';
    entryPanel.open = true;
    entryPanel.scrollIntoView({ block: 'start' });
    inputs.name.focus();
  }

  function requestDelete(id) {
    const item = items.find((candidate) => candidate.id === id);
    if (!item) return;
    pendingDeleteId = id;
    deleteMessage.textContent = `「${item.name}」を削除します。`;
    deleteDialog.showModal();
  }

  function deletePendingItem() {
    const item = items.find((candidate) => candidate.id === pendingDeleteId);
    if (!item) return;
    items = items.filter((candidate) => candidate.id !== pendingDeleteId);
    if (inputs.id.value === pendingDeleteId) resetForm();
    pendingDeleteId = null;
    if (saveItems()) {
      render();
      showStatus(`「${item.name}」を削除しました。`);
      listHeading.focus();
    }
  }

  function renderTotals() {
    const totals = logic.monthlyTotals(items);
    document.getElementById('total-jpy').textContent = formatMoney(totals.JPY, 'JPY');
    document.getElementById('total-usd').textContent = formatMoney(totals.USD, 'USD');
  }

  function renderGroup(group, rows) {
    const section = element('section', `group-section group-${group.id}`);
    const headingId = `group-${group.id}-heading`;
    const heading = element('h3', 'group-heading');
    heading.id = headingId;
    heading.append(element('span', 'group-dot'));
    heading.append(document.createTextNode(`${group.label} ${rows.length}件`));
    section.append(heading);

    const wrapper = element('div', 'table-wrapper');
    wrapper.tabIndex = 0;
    wrapper.setAttribute('role', 'region');
    wrapper.setAttribute('aria-labelledby', headingId);

    const table = element('table');
    const caption = element('caption', 'visually-hidden', `${group.label}の項目`);
    table.append(caption);

    const thead = element('thead');
    const headRow = element('tr');
    for (const label of ['名前', '種別', '期限', '残り', '金額', '周期', '状態', '操作']) {
      headRow.append(element('th', '', label));
    }
    thead.append(headRow);
    table.append(thead);

    const tbody = element('tbody');
    for (const item of rows) {
      const row = element('tr');
      const nameCell = element('th', '', item.name);
      nameCell.scope = 'row';
      if (item.memo) {
        nameCell.append(element('div', 'item-memo', item.memo));
      }
      row.append(nameCell);
      row.append(element('td', '', TYPE_LABELS[item.type]));

      const dateCell = element('td');
      const time = element('time', '', item.effectiveDate);
      time.dateTime = item.effectiveDate;
      dateCell.append(time);
      row.append(dateCell);

      const daysCell = element('td');
      daysCell.append(element('span', 'days-label', daysLabel(item.days)));
      row.append(daysCell);

      row.append(element('td', '', formatMoney(item.amount, item.currency)));
      row.append(element('td', '', CYCLE_LABELS[item.cycle]));
      row.append(element('td', '', STATUS_LABELS[item.status]));

      const actionsCell = element('td');
      const actions = element('div', 'row-actions');
      const editButton = element('button', '', '編集');
      editButton.type = 'button';
      editButton.setAttribute('aria-label', `${item.name}を編集`);
      editButton.addEventListener('click', () => startEdit(item.id));
      const deleteButton = element('button', '', '削除');
      deleteButton.type = 'button';
      deleteButton.setAttribute('aria-label', `${item.name}を削除`);
      deleteButton.addEventListener('click', () => requestDelete(item.id));
      actions.append(editButton, deleteButton);
      actionsCell.append(actions);
      row.append(actionsCell);
      tbody.append(row);
    }

    table.append(tbody);
    wrapper.append(table);
    section.append(wrapper);
    return section;
  }

  function render() {
    const today = logic.todayString();
    const decorated = items.map((item) => logic.itemWithDeadline(item, today));
    renderTotals();
    emptyState.hidden = items.length !== 0;
    groupsContainer.textContent = '';

    for (const group of GROUPS) {
      const rows = decorated
        .filter((item) => item.group === group.id)
        .sort((a, b) => logic.compareDateStrings(a.effectiveDate, b.effectiveDate) || a.name.localeCompare(b.name, 'ja'));
      if (rows.length) {
        groupsContainer.append(renderGroup(group, rows));
      }
    }
  }

  function exportItems() {
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      items,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `subradar-${logic.todayString()}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showStatus(`${items.length}件をエクスポートしました。`);
  }

  function parseImportPayload(parsed) {
    const list = Array.isArray(parsed) ? parsed : parsed && parsed.items;
    if (!Array.isArray(list)) {
      throw new Error('items 配列がありません');
    }
    const imported = list.map((entry, index) => {
      const item = normalizeItem(entry);
      if (!item) throw new Error(`${index + 1}件目の形式が不正です`);
      return item;
    });
    const seen = new Set();
    for (const item of imported) {
      if (seen.has(item.id)) item.id = createId();
      seen.add(item.id);
    }
    return imported;
  }

  async function importSelectedFile() {
    const file = importFile.files && importFile.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const imported = parseImportPayload(parsed);
      items = imported;
      resetForm();
      if (saveItems()) {
        render();
        showStatus(`${imported.length}件をインポートしました。現在のデータは置き換わりました。`);
      }
    } catch (error) {
      showStatus(`インポートできませんでした: ${error.message}`, true);
    } finally {
      importFile.value = '';
    }
  }

  function linkError(control, shown) {
    const errorId = control.dataset.error;
    if (!errorId) return;
    const ids = (control.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length) control.setAttribute('aria-describedby', ids.join(' '));
    else control.removeAttribute('aria-describedby');
  }

  function spokenText(node) {
    return node.textContent.replace(/\s+/g, ' ').trim();
  }

  function setupValidationMessages() {
    const flagged = new WeakSet();
    const announced = new WeakSet();
    let announceTimer;

    function announceError(control) {
      const error = document.getElementById(control.dataset.error);
      if (!error || !validationAnnouncer) return;
      const label = control.labels && control.labels[0] ? `${spokenText(control.labels[0])}: ` : '';
      clearTimeout(announceTimer);
      validationAnnouncer.textContent = '';
      announceTimer = setTimeout(() => {
        validationAnnouncer.textContent = label + spokenText(error);
      }, 500);
    }

    function syncAria(control, announce = false) {
      if (!control.matches || !control.matches('input, select, textarea')) return;
      const invalid = control.matches(':user-invalid');
      if (invalid) {
        if (announce && !announced.has(control)) {
          announceError(control);
          announced.add(control);
        }
        control.setAttribute('aria-invalid', 'true');
        linkError(control, true);
        flagged.add(control);
      } else if (flagged.has(control) || control.getAttribute('aria-invalid') !== 'true') {
        control.setAttribute('aria-invalid', 'false');
        linkError(control, false);
        flagged.delete(control);
        announced.delete(control);
      }
    }

    form.querySelectorAll('input, select, textarea').forEach((control) => syncAria(control));
    form.addEventListener('blur', (event) => syncAria(event.target, true), true);
    form.addEventListener('input', (event) => {
      if (event.target.hasAttribute('aria-invalid')) syncAria(event.target);
    });
    form.addEventListener('change', (event) => syncAria(event.target, true), true);
    form.addEventListener('invalid', (event) => {
      announced.add(event.target);
      syncAria(event.target);
    }, true);
    form.addEventListener('reset', () => {
      setTimeout(() => [...form.elements].forEach((control) => syncAria(control)));
    });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const item = readFormItem();
    if (!item) {
      showStatus('入力内容を確認してください。', true);
      return;
    }
    const existingIndex = items.findIndex((candidate) => candidate.id === item.id);
    const isEdit = existingIndex >= 0;
    if (isEdit) items.splice(existingIndex, 1, item);
    else items.push(item);
    if (!saveItems()) return;
    render();
    showStatus(isEdit ? `「${item.name}」を更新しました。` : `「${item.name}」を追加しました。`);
    resetForm();
    entryPanel.open = false;
  });

  cancelButton.addEventListener('click', () => {
    resetForm();
    inputs.name.focus();
  });

  deleteDialog.addEventListener('close', () => {
    if (deleteDialog.returnValue === 'delete') deletePendingItem();
    else pendingDeleteId = null;
  });

  sampleButton.addEventListener('click', () => {
    items = sampleItems();
    if (saveItems()) {
      render();
      showStatus('サンプルを読み込みました。');
    }
  });

  exportButton.addEventListener('click', exportItems);
  importButton.addEventListener('click', () => importFile.click());
  importFile.addEventListener('change', importSelectedFile);

  setupValidationMessages();
  resetForm();
  render();
})();
