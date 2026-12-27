// Keep the card editor open behind the thread so drafts are independent.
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
  const time = document.createElement('time');
  time.dateTime = comment.created_at;
  time.textContent = new Date(comment.created_at).toLocaleString();
  const body = document.createElement('p');
  body.textContent = comment.body;
  row.append(author, time, body);
  if (comment.mine && !readOnly) {
    const version = threadVersion;
    row.append(actionButton('Delete comment', async () => {
      if (!confirm('Delete your comment?')) return;
      await api(threadPath + '/' + comment.id, 'DELETE');
      if (version !== threadVersion) return;
      row.remove();
      if (!thread.children.length) commentStatus.textContent = 'No comments yet.';
    }, commentStatus));
  }
  thread.append(row);
}

find('#open-comments').onclick = async () => {
  const version = ++threadVersion;
  threadPath = 'boards/' + selected + '/cards/' + target.id + '/comments';
  find('#topic').textContent = target.title;
  thread.replaceChildren();
  message.value = '';
  message.disabled = readOnly;
  find('#composer').hidden = post.hidden = readOnly;
  post.disabled = true;
  commentStatus.textContent = 'Loading comments…';
  populateMentions();
  discussion.showModal();
  try {
    const comments = await api(threadPath);
    if (version !== threadVersion) return;
    comments.forEach(displayComment);
    commentStatus.textContent = comments.length ? '' : 'No comments yet.';
    post.disabled = false;
  } catch (error) {
    if (version === threadVersion) commentStatus.textContent = error.message;
  }
};

find('#discussion form').onsubmit = async event => {
  event.preventDefault();
  if (readOnly || post.disabled) return;
  const version = threadVersion;
  post.disabled = message.disabled = true;
  try {
    const comment = await api(threadPath, 'POST', { body: message.value });
    if (version !== threadVersion) return;
    displayComment(comment);
    message.value = '';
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

find('#close-comments').onclick = () => discussion.close();
discussion.onclose = () => {
  threadVersion++;
  thread.replaceChildren();
  message.value = '';
  find('#topic').textContent = '';
};

let commentRefresh = 0;
async function refreshComments() {
  const version = threadVersion;
  const refresh = ++commentRefresh;
  try {
    const comments = await api(threadPath);
    if (!discussion.open || version !== threadVersion || refresh !== commentRefresh) return;
    thread.replaceChildren();
    comments.forEach(displayComment);
    commentStatus.textContent = comments.length ? '' : 'No comments yet.';
  } catch (error) {
    if (version === threadVersion) commentStatus.textContent = error.message;
  }
}
