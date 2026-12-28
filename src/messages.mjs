// @ts-check
const en = {
  // Panel
  decision: 'Decision', report: 'Report', design: 'Design', living: 'Living',
  unread: 'Unread', done: 'Done', refresh: 'Refresh', noItems: 'No items',
  filter: 'Filter', all: 'All', decisions: 'Decisions', reports: 'Reports', designs: 'Designs', past: 'Past',
  count: '{count} total',
  questionsWaiting: 'Questions to answer: {count}. Open the page to answer',
  notDelivered: 'Your answer is saved but has not reached the bot. Open the page and send it again',
  answered: 'Answered',
  itemNumber: 'Item #{item}',
  newVersion: 'New version', stale: 'Outdated', lastUpdate: 'Last updated',
  putAway: 'Put away', putAwayHint: 'Put away (moves to Past)',
  pinned: 'Pinned pages', incoming: 'Incoming',
  nothingIncoming: 'Nothing has arrived', nothingMatches: 'Nothing matches this filter',
  statusBar: 'Bot Inbox: keeps its worker running so that page links open',

  // Reasons a Living page is outdated
  staleHours: 'Not updated in the last {hours} h',
  staleMissing: 'The automation that updates this page was not found',
  staleDisabled: 'The automation that updates this page is turned off',
  staleNotUpdated: 'The last run did not update this page',
  staleNotRun: 'The scheduled run did not happen',

  // Page
  pageMeta: 'Owner {bot} · Last updated {when} · Version {version}',
  version: 'Version {version}',
  currentSummary: 'Current summary',
  conclusion: 'Conclusion and request',
  questionsInBody: 'Decisions to make: {count}. Answer each one as you read.',
  replyOnItem: 'Answer on the item (#{item})',
  decide: 'Your decisions',
  question: 'Question {n}. {text}',
  questionShort: 'Question {n}',
  recommended: 'Recommended',
  reason: 'Reason: {reason}',
  clearChoice: 'Clear choice',
  note: 'Questions or notes',
  overallNote: 'Questions or notes on the whole page',
  unansweredLabel: 'Unanswered questions:',
  listSeparator: ', ',
  send: 'Send answers',
  cannotSend: 'Answers cannot be sent from this page. Open it again from the Bot Inbox panel in Orca or from the link on the item.',
  sending: 'Sending…',
  sent: 'Sent. The bot has received your answers ({when}). You can change them and send again.',
  sentNotDelivered: 'Your answers are saved but could not be delivered to the bot: {error} Press "Send answers" to try again.',
  delivering: 'Your answers are saved and are being sent to the bot. Open this page again in a moment to see whether they arrived.',
  savedOnly: 'Your answers are saved. They will not reach a bot because this page has no item number.',
  sendFailed: 'Could not send: {error}',
  sendUnreachable: 'Could not send. Check that Orca is running: {error}',

  // Answers as text
  answerIntro: 'Answered "{title}" in Bot Inbox (item #{item}, Inbox ID {id}).',
  answer: 'Answer: {answer}',
  notChosen: '(none chosen)',
  noteLine: 'Questions or notes: {note}',
  overallNoteLine: 'Questions or notes on the whole page: {note}',

  // Answer errors
  noQuestions: 'This item has no questions to answer',
  pageReplaced: 'This page has been replaced by a newer version. Open it again before answering',
  answerObject: 'The answer must be an object',
  answerEmpty: 'Choose an option or write a question or note',
  answerTooLong: 'The answer is too long',
  answerUnreadable: 'The answer could not be read',
  unknownChoice: 'Unknown choice for question {id}',
  noteTooLong: 'Notes must be text of at most {max} characters',
  sendJson: 'Send the answer as JSON',
  notFound: 'Not found',
  methodNotAllowed: 'Method not allowed',
  orcaUnreadable: 'The response from orca could not be read',
  orcaFailed: 'orca failed',
  chatNotFound: 'The bot chat for item #{item} was not found.',

  // Question format errors
  questionsCount: 'Questions must be a list of 1 to 20 questions',
  questionObject: 'Question {n} must be an object',
  questionId: 'Question {n}: id must be unique letters, digits, - or _',
  questionText: 'Question {n}: text is required',
  questionOptions: 'Question {n}: options must list 2 to 10 choices',
  optionLabel: 'Question {n}: option {option} needs a label',
  recommendedBoolean: 'Question {n}: recommended must be true or false',
  recommendedOne: 'Question {n}: only one option can be recommended',
  questionField: 'Question {n}: {field} must be a nonblank string of at most {max} characters',
  unknownQuestionMarker: 'Body marker {{question:{id}}} does not match any question',
  duplicateQuestionMarker: 'Body marker {{question:{id}}} appears more than once',

  // Entry errors
  invalidId: 'Invalid item ID',
  noEntry: 'No entry {id} in {dir}',
  idMismatch: 'ID does not match filename',
  urlScheme: 'The URL must use HTTP(S)',
  nothingToOpen: 'No URL or HTML file',

  // inbox-add
  expectedPairs: 'Expected --name value pairs',
  unknownOption: 'Unknown option',
  replaceLiving: 'Living pages are updated with --kind living --key, not --replace',
  replaceKind: '--replace cannot change the kind ({kind})',
  replaceUrl: '--replace works on pages: use --body-path or --html-path, on an entry without --url',
  replaceQuestions: 'This entry has questions, which need --body-path',
  required: 'Required: --bot NAME --kind decision|report|design|living --title TITLE --summary SUMMARY',
  oneSource: 'Specify exactly one of --url, --html-path and --body-path',
  bodyExtension: '--body-path must end in .md or .html',
  decisionItem: 'Decision requires --item',
  itemPositive: '--item must be a positive number',
  livingKey: 'Living requires --key of lowercase letters, digits and -',
  livingBody: 'Living requires --body-path or --html-path: its link must stay the same across updates',
  livingQuestions: 'Living pages take no questions; ask in a decision page and link it',
  automationId: '--automation must be an Orca automation ID',
  staleAfter: '--stale-after must be a number of hours',
  livingOnly: '--key, --automation and --stale-after are only for --kind living',
  questionsBody: '--questions-path needs --body-path: questions are answered in the Inbox page',
  otherOwner: '{id} belongs to {bot}; only its owner can update it',
  wasPutAway: '{id} was put away in the panel; it stays out of the list. Stop its automation if it is no longer needed.',
  createdTwice: '{id} was created at the same time; run again to update it',
  openLink: 'Open "{title}" in Bot Inbox',

  // inbox-read
  readUsage: 'Usage: inbox-read.mjs ID [--dir PATH] [--json]',
  readStatus: 'Status: {status} ({read}, version {version})',
  statusOpen: 'open', statusAnswered: 'answered', statusDone: 'done',
  isRead: 'read', isUnread: 'unread',
  answeredAt: 'Answered at: {at}',
  noAnswerYet: 'Answer: none yet',
  noQuestionsPage: 'Answer: this page has no questions'
}

/** @type {Record<keyof typeof en, string>} */
const ja = {
  decision: '判断', report: '報告', design: '設計', living: 'いつも見る',
  unread: '未読', done: '完了', refresh: '更新', noItems: '項目はありません',
  filter: '絞り込み', all: 'すべて', decisions: '判断', reports: '報告', designs: '設計', past: '過去',
  count: '{count} 件',
  questionsWaiting: '問いが {count} 件あります。開いて答えてください',
  notDelivered: '答えは保存しましたが、bot に届いていません。開いて送り直してください',
  answered: '答えました',
  itemNumber: '項目 #{item}',
  newVersion: '新しい版', stale: '古い', lastUpdate: '最終更新',
  putAway: '片付ける', putAwayHint: '一覧から片付ける（過去へ移動）',
  pinned: 'いつも見るページ', incoming: '届いたもの',
  nothingIncoming: 'いま届いているものはありません', nothingMatches: 'この絞り込みに当てはまるものはありません',
  statusBar: 'Bot Inbox: ページのリンクを開けるよう、worker を動かし続けています',

  staleHours: '{hours} 時間以上更新されていません',
  staleMissing: '更新元の automation が見つかりません',
  staleDisabled: '更新元の automation が止まっています',
  staleNotUpdated: '最後の実行で更新されていません',
  staleNotRun: '予定の時刻をすぎても実行されていません',

  pageMeta: '持ち主 {bot} · 最終更新 {when} · 版 {version}',
  version: '版 {version}',
  currentSummary: 'いまの要点',
  conclusion: '結論と、してほしいこと',
  questionsInBody: '決めてほしいことが {count} 件あります。本文を読みながら、その場で答えてください',
  replyOnItem: '項目で答える（#{item}）',
  decide: '決めてほしいこと',
  question: '問い {n}. {text}',
  questionShort: '問い {n}',
  recommended: 'おすすめ',
  reason: '理由: {reason}',
  clearChoice: '選択を外す',
  note: '質問・備考',
  overallNote: '全体の質問・備考',
  unansweredLabel: 'まだ答えていない問い:',
  listSeparator: '、',
  send: '答えを送る',
  cannotSend: 'このページからは送れません。Orca の Bot Inbox パネルか、項目のリンクから開き直してください。',
  sending: '送っています…',
  sent: '送りました。bot に届いています（{when}）。直して送り直すこともできます。',
  sentNotDelivered: '答えは保存しましたが、bot に届けられませんでした: {error} もう一度「答えを送る」を押すと送り直します。',
  delivering: '答えは保存しました。bot に送っているところです。少しあとで開き直すと、届いたかが分かります。',
  savedOnly: '答えは保存しました。項目番号がないため bot には届きません。',
  sendFailed: '送れませんでした: {error}',
  sendUnreachable: '送れませんでした。Orca が動いているか確かめてください: {error}',

  answerIntro: 'Bot Inbox で「{title}」に答えました（項目 #{item}、Inbox ID {id}）。',
  answer: '答え: {answer}',
  notChosen: '（選んでいない）',
  noteLine: '質問・備考: {note}',
  overallNoteLine: '全体の質問・備考: {note}',

  noQuestions: 'このページには答える問いがありません',
  pageReplaced: 'ページが新しい版に差し替わっています。開き直してから答えてください',
  answerObject: '答えの形が正しくありません',
  answerEmpty: '選択肢を選ぶか、質問・備考を書いてください',
  answerTooLong: '答えが長すぎます',
  answerUnreadable: '答えを読めませんでした',
  unknownChoice: '問い {id} にない選択肢です',
  noteTooLong: '質問・備考は {max} 文字以内で書いてください',
  sendJson: 'JSON で送ってください',
  notFound: '見つかりません',
  methodNotAllowed: 'この操作はできません',
  orcaUnreadable: 'orca の応答を読めませんでした',
  orcaFailed: 'orca が失敗しました',
  chatNotFound: '項目 #{item} の bot のチャットが見つかりません。',

  questionsCount: '問いは 1〜20 件の一覧で渡してください',
  questionObject: '問い {n}: オブジェクトで書いてください',
  questionId: '問い {n}: id は重ならない英数字・-・_ で書いてください',
  questionText: '問い {n}: text が必要です',
  questionOptions: '問い {n}: options には選択肢を 2〜10 個書いてください',
  optionLabel: '問い {n}: 選択肢 {option} に label が必要です',
  recommendedBoolean: '問い {n}: recommended は true か false で書いてください',
  recommendedOne: '問い {n}: おすすめにできる選択肢は 1 つだけです',
  questionField: '問い {n}: {field} は空でない {max} 文字以内の文字列で書いてください',
  unknownQuestionMarker: '本文の {{question:{id}}} に当たる問いがありません',
  duplicateQuestionMarker: '本文に {{question:{id}}} が 2 回以上あります',

  invalidId: '項目の ID が正しくありません',
  noEntry: '{id} は {dir} にありません',
  idMismatch: 'ID がファイル名と一致しません',
  urlScheme: 'URL は HTTP(S) で指定してください',
  nothingToOpen: '開く URL も HTML ファイルもありません',

  expectedPairs: '--名前 値 の組で指定してください',
  unknownOption: '知らないオプションがあります',
  replaceLiving: 'いつも見るページは --replace ではなく --kind living --key で更新してください',
  replaceKind: '--replace では種類（{kind}）を変えられません',
  replaceUrl: '--replace はページ用です。--url のない項目に、--body-path か --html-path で使ってください',
  replaceQuestions: 'この項目には問いがあるため、--body-path が必要です',
  required: '必須: --bot 名前 --kind decision|report|design|living --title 題名 --summary 要約',
  oneSource: '--url・--html-path・--body-path のどれか 1 つだけを指定してください',
  bodyExtension: '--body-path は .md か .html のファイルにしてください',
  decisionItem: '--kind decision には --item が必要です',
  itemPositive: '--item は正の整数で指定してください',
  livingKey: '--kind living には、英小文字・数字・- の --key が必要です',
  livingBody: '--kind living には --body-path か --html-path が必要です。更新してもリンクを変えないためです',
  livingQuestions: 'いつも見るページに問いは付けられません。判断のページで聞いて、リンクしてください',
  automationId: '--automation には Orca の automation の ID を指定してください',
  staleAfter: '--stale-after は時間数で指定してください',
  livingOnly: '--key・--automation・--stale-after は --kind living だけで使えます',
  questionsBody: '--questions-path には --body-path が必要です。問いには Inbox のページで答えるためです',
  otherOwner: '{id} の持ち主は {bot} です。更新できるのは持ち主だけです',
  wasPutAway: '{id} はパネルで片付けられているため、一覧には出ません。もう要らなければ automation を止めてください。',
  createdTwice: '{id} が同時に作られました。もう一度実行すると更新できます',
  openLink: 'Bot Inbox で「{title}」を開く',

  readUsage: '使い方: inbox-read.mjs ID [--dir パス] [--json]',
  readStatus: '状態: {status}（{read}、版 {version}）',
  statusOpen: '未対応', statusAnswered: '回答済み', statusDone: '完了',
  isRead: '既読', isUnread: '未読',
  answeredAt: '答えた時刻: {at}',
  noAnswerYet: '答え: まだありません',
  noQuestionsPage: '答え: 問いのないページです'
}

export const messages = { en, ja }

/**
 * @typedef {keyof typeof messages} Language
 * @typedef {keyof typeof en} MessageKey
 * @typedef {(key: MessageKey, values?: Record<string, string | number>) => string} Translate
 */

/** @type {(value: unknown) => value is Language} */
export const isLanguage = (value) => value === 'en' || value === 'ja'

/** The first language tag in an OS or browser locale; anything but Japanese is English.
 * @param {string} locale @returns {Language} */
export const languageOf = (locale) => /[a-z]{2,}/i.exec(locale)?.[0].toLowerCase() === 'ja' ? 'ja' : 'en'

/** @param {Language} language @returns {Translate} */
export const translator = (language) => (key, values = {}) =>
  messages[language][key].replace(/\{(\w+)\}/g, (_, name) => String(values[name]))

/** An error whose text is chosen where it is shown.
 * @param {MessageKey} key @param {Record<string, string | number>} [values] */
export const failure = (key, values) => Object.assign(new Error(translator('en')(key, values)), { key, values })

/** Text from Node, the OS or the orca CLI has no key and is shown as it came.
 * @param {any} error @param {Translate} t @returns {string} */
export const explain = (error, t) => error.key ? t(error.key, error.values) : error.message
