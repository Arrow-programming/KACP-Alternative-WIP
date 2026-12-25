/**
 * A project page: editor, discussion, spin-offs, contributors and settings.
 * @module lib/discussions
 */

/**
 * @param {Object} comment
 * @returns {boolean}
 * @function containsPinnedComment
 * @memberof module:lib/discussions~
 */
const containsPinnedComment = comment => comment.is_pinned || comment.replies.some(containsPinnedComment);

/**
 * Groups comments under their top-level comment. Threads with pinned replies sort those first.
 * @param {Object[]} comments
 * @returns {Object[]}
 * @function buildThreads
 * @memberof module:lib/discussions~
 */
export function buildThreads(comments) {
  const threads = comments.map(comment => ({ ...comment, replies: [] }));
  const byId = new Map(threads.map(comment => [comment.id, comment]));
  const roots = [];

  for (const comment of threads) {
    let root = comment;
    const visited = new Set;
    while (root.parent_id && byId.has(root.parent_id) && !visited.has(root.id)) {
      visited.add(root.id);
      root = byId.get(root.parent_id);
    }

    if (root.id === comment.id) roots.push(comment);
    else root.replies.push(comment);
  }

  // /**
  //  * @param {Object} comment
  //  * @returns {boolean}
  //  * @function containsPinned
  //  * @memberof module:lib/discussions~
  //  */
  // function containsPinned(comment) {
  //   return comment.is_pinned || comment.replies.some(containsPinned);
  // }

  // /**
  //  * Pinned first, then oldest.
  //  * @param {Object} comment
  //  * @function sortReplies
  //  * @memberof module:lib/discussions~
  //  */
  // function sortReplies(comment) {
  //   comment.replies.sort((left, right) => {
  //     const leftPinned = containsPinned(left);
  //     const rightPinned = containsPinned(right);
  //     if (leftPinned !== rightPinned) return leftPinned ? -1 : 1;
  //     return new Date(left.created_at).getTime() - new Date(right.created_at).getTime();
  //   });
  //   comment.replies.forEach(sortReplies);
  // }

  // roots.forEach(sortReplies);
  return roots;
}

/**
 * Vote score that decays with age.
 * @param {Object} comment
 * @returns {number}
 * @function trendScore
 * @memberof module:pages/Project~
 */
const trendScore = comment => {
  const ageHours = Math.max(0, (Date.now() - new Date(comment.created_at).getTime()) / 3600000);
  return (comment.upvotes - comment.downvotes + 1) / Math.pow(ageHours + 2, 0.6);
};

/**
 * 
 * @param {Object[]} threads 
 * @param {'top' | 'trending'} commentSort 
 * @returns 
 */
export function sortThreads(threads, commentSort) {
  return [...threads].sort((left, right) => {
    const leftPinned = containsPinnedComment(left);
    const rightPinned = containsPinnedComment(right);
    if (leftPinned !== rightPinned) return leftPinned ? -1 : 1;
    const leftTime = new Date(left.created_at).getTime();
    const rightTime = new Date(right.created_at).getTime();
    if (commentSort === 'top') {
      const voteDifference = (right.upvotes - right.downvotes) - (left.upvotes - left.downvotes);
      return voteDifference || rightTime - leftTime;
    }
    if (commentSort === 'trending') {
      return trendScore(right) - trendScore(left) || rightTime - leftTime;
    }
    return rightTime - leftTime;
  });
}