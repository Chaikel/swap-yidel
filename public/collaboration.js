const activityHistory = find('#activity-history');
const activityStatus = find('#activity-status');
const activityList = find('#activity-list');
let activityVersion = 0;

async function refreshActivity() {
  const version = ++activityVersion;
  try {
    const rows = await api('boards/' + selected + '/activity');
    if (version !== activityVersion || !activityHistory.open) return;
    activityList.replaceChildren();
    for (const event of rows) {
      const row = document.createElement('li');
      const actor = document.createElement('strong');
      actor.textContent = event.actor || 'Former member';
      const action = document.createElement('span');
      action.textContent = event.action + (event.subject ? ' · ' + event.subject : '');
      const time = document.createElement('time');
      time.dateTime = event.created_at;
      time.textContent = new Date(event.created_at).toLocaleString();
      const icon = document.createElement('span');
      icon.className = 'activity-avatar';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = (event.actor || '?').slice(0, 1).toUpperCase();
      const content = document.createElement('div');
      content.append(actor, action, time);
      row.append(icon, content);
      activityList.append(row);
    }
    activityStatus.textContent = rows.length ? '' : 'Activity will appear here as people work on this board.';
  } catch (error) {
    if (version === activityVersion) {
      activityList.replaceChildren();
      activityStatus.textContent = error.message;
    }
  }
}
find('#open-activity').onclick = () => {
  activityStatus.textContent = 'Loading activity…';
  activityHistory.showModal();
  refreshActivity();
};
find('#refresh-activity').onclick = refreshActivity;
find('#close-activity').onclick = () => activityHistory.close();
activityHistory.addEventListener('close', () => {
  activityVersion++;
  activityList.replaceChildren();
  activityStatus.textContent = '';
});

const attachments = find('#attachment-section');
const attachmentList = find('#attachment-list');
const attachmentStatus = find('#attachment-status');
const attachmentFile = find('#attachment-file');
const uploadAttachment = find('#upload-attachment');
let attachmentVersion = 0;
let attachmentPath;
let attachmentRequest = 0;

function fileSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

async function refreshAttachments() {
  const view = attachmentVersion;
  const request = ++attachmentRequest;
  if (!attachmentPath || attachments.hidden) return;
  try {
    const files = await api(attachmentPath);
    if (view !== attachmentVersion || request !== attachmentRequest || !dialog.open || attachments.hidden) return;
    attachmentList.replaceChildren();
    for (const file of files) {
      const row = document.createElement('li');
      const info = document.createElement('div');
      const link = document.createElement('a');
      link.href = '/api/' + attachmentPath + '/' + file.id;
      link.download = file.filename;
      link.textContent = file.filename;
      const detail = document.createElement('small');
      detail.textContent = fileSize(file.size) + ' · ' + (file.uploaded_by || 'Former member');
      info.append(link, detail);
      row.append(info);
      if (file.can_delete && !readOnly) {
        const remove = actionButton('Remove', async () => {
          if (!confirm('Remove attachment “' + file.filename + '”?')) { remove.disabled = false; return; }
          await api(attachmentPath + '/' + file.id, 'DELETE');
          if (view === attachmentVersion) await refreshAttachments();
        }, attachmentStatus);
        remove.setAttribute('aria-label', 'Remove attachment ' + file.filename);
        row.append(remove);
      }
      attachmentList.append(row);
    }
    attachmentStatus.textContent = files.length ? '' : 'No attachments yet.';
  } catch (error) {
    if (view === attachmentVersion && request === attachmentRequest) {
      attachmentList.replaceChildren();
      attachmentStatus.textContent = error.message;
    }
  }
}

function showAttachmentSection(card) {
  attachmentVersion++;
  attachmentList.replaceChildren();
  attachmentFile.value = '';
  attachmentPath = card ? 'boards/' + selected + '/cards/' + card.id + '/attachments' : null;
  attachments.hidden = !card;
  find('#attachment-upload').hidden = readOnly;
  uploadAttachment.disabled = readOnly;
  attachmentFile.disabled = readOnly;
  attachmentStatus.textContent = card ? 'Loading attachments…' : '';
  if (card) refreshAttachments();
}

uploadAttachment.onclick = async () => {
  const file = attachmentFile.files[0];
  if (!file) { attachmentStatus.textContent = 'Choose a file first.'; return; }
  if (!file.size || file.size > 5 * 1024 * 1024) { attachmentStatus.textContent = 'Files must be between 1 byte and 5 MB.'; return; }
  const view = attachmentVersion;
  uploadAttachment.disabled = true;
  attachmentFile.disabled = true;
  attachmentStatus.textContent = 'Uploading…';
  try {
    const response = await fetch('/api/' + attachmentPath, {
      method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-Tack-Filename': encodeURIComponent(file.name), 'X-Tack-Connection': connectionId },
      body: file,
    });
    if (response.status === 401) { location.replace('/login'); return; }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Upload failed.');
    if (view !== attachmentVersion) return;
    attachmentFile.value = '';
    await refreshAttachments();
  } catch (error) {
    if (view === attachmentVersion) attachmentStatus.textContent = error.message;
  } finally {
    if (view === attachmentVersion) uploadAttachment.disabled = attachmentFile.disabled = readOnly;
  }
};

dialog.addEventListener('close', () => showAttachmentSection(null));

const mentionSelect = find('#mention-member');
function populateMentions() {
  mentionSelect.replaceChildren(new Option('Select a member…', ''));
  const myEmail = find('#identity').textContent.trim().toLowerCase();
  for (const member of membersById.values()) {
    if (member.email.toLowerCase() === myEmail) continue;
    mentionSelect.add(new Option(member.email, member.email));
  }
  find('#mention-tools').hidden = readOnly || mentionSelect.options.length < 2;
}
mentionSelect.onchange = () => {
  if (!mentionSelect.value || readOnly) return;
  const preceding = message.value[message.selectionStart - 1];
  const token = (preceding && !/[\s(,;:]/.test(preceding) ? ' ' : '') + '@[' + mentionSelect.value + '] ';
  mentionSelect.value = '';
  if (message.value.length - (message.selectionEnd - message.selectionStart) + token.length > 2000) {
    commentStatus.textContent = 'This comment is too long to add another mention.';
    return;
  }
  message.setRangeText(token, message.selectionStart, message.selectionEnd, 'end');
  message.focus();
};
