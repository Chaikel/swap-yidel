const discussion = find('#discussion');
const thread = find('#thread');
const message = find('#message');
const commentStatus = find('#comment-status');
const post = find('#post-comment');
let threadPath;
let threadVersion = 0;

function displayComment(comment) {
  if (thread.querySelector('[data-id="' + comment.id + '"]')) return;
  const row = document.createElement('li');
  row.dataset.id = comment.id;
  const author = document.createElement('strong');
  author.textContent = comment.author || 'Deleted account';
  author.title = comment.author_email || '';
  const time = document.createElement('time');
  time.dateTime = comment.created_at;
  time.textContent = new Date(comment.created_at).toLocaleString();
  const body = document.createElement('p');
  people.write(body, comment.body);
  row.append(author, time, body);
  if (comment.mine && !readOnly) {
    const version = threadVersion;
    row.append(actionButton('Delete comment', async () => {
      if (!await ask('Delete comment?', 'Your comment will be deleted for everyone.', 'Delete comment')) return;
      await api(threadPath + '/' + comment.id, 'DELETE');
      if (version !== threadVersion) return;
      row.remove();
      if (!thread.children.length) commentStatus.textContent = 'No comments yet.';
    }, commentStatus));
  }
  thread.append(row);
}

// Comments sit beside the card's details. They save on their own, not with the card.
async function showComments(card) {
  const version = ++threadVersion;
  threadPath = card && 'boards/' + selected + '/cards/' + card.id + '/comments';
  thread.replaceChildren();
  message.value = '';
  commentStatus.textContent = '';
  if (!card) return;
  message.disabled = readOnly;
  find('#composer').hidden = readOnly;
  post.disabled = true;
  commentStatus.textContent = 'Loading comments…';
  populateMentions();
  try {
    const comments = await api(threadPath);
    if (version !== threadVersion) return;
    comments.forEach(displayComment);
    commentStatus.textContent = comments.length ? '' : 'No comments yet.';
    post.disabled = false;
  } catch (error) {
    if (version === threadVersion) commentStatus.textContent = error.message;
  }
}

post.onclick = async () => {
  if (readOnly || post.disabled) return;
  if (!message.value.trim()) {
    commentStatus.textContent = 'Write a comment first.';
    return message.focus();
  }
  const version = threadVersion;
  post.disabled = message.disabled = true;
  try {
    const comment = await api(threadPath, 'POST', { body: message.value });
    if (version !== threadVersion) return;
    displayComment(comment);
    message.value = '';
    find('[role=alert]').textContent = '';
    commentStatus.textContent = 'Comment posted.';
  } catch (error) {
    if (version === threadVersion) commentStatus.textContent = error.message;
  } finally {
    if (version === threadVersion) {
      post.disabled = message.disabled = false;
      message.focus();
    }
  }
};

// The close event arrives late, after another window may have opened.
dialog.addEventListener('close', () => { if (!dialog.open) showComments(null); });

let commentRefresh = 0;
async function refreshComments() {
  if (!threadPath) return;
  const version = threadVersion;
  const refresh = ++commentRefresh;
  try {
    const comments = await api(threadPath);
    if (version !== threadVersion || refresh !== commentRefresh) return;
    thread.replaceChildren();
    comments.forEach(displayComment);
    commentStatus.textContent = comments.length ? '' : 'No comments yet.';
  } catch (error) {
    if (version === threadVersion) commentStatus.textContent = error.message;
  }
}
