import { defineCheck } from 'orca/testing'
import { translator } from './messages.mjs'
import type { Item } from './protocol'

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

const sampleItems: Item[] = [
  {
    id: 'living-sample-progress',
    bot: 'SampleBot',
    kind: 'living',
    title: '今週の進み具合ボード',
    summary: '完了 4 件、作業中 2 件、確認待ち 1 件です。',
    createdAt: ago(60 * 24 * 10),
    updatedAt: ago(18),
    automationName: '進み具合まとめ',
    htmlPath: '/tmp/sample-progress.html',
    status: 'open',
    read: false,
    past: false
  },
  {
    id: 'living-sample-morning',
    bot: 'SampleBot',
    kind: 'living',
    title: '朝ボード（全体）',
    summary: '今日の予定と確認待ちの一覧です。',
    createdAt: ago(60 * 24 * 20),
    updatedAt: ago(140),
    automationName: '朝ボード更新',
    htmlPath: '/tmp/sample-morning.html',
    status: 'open',
    read: true,
    past: false
  },
  {
    id: 'living-sample-deps',
    bot: 'WatchBot',
    kind: 'living',
    title: '依存パッケージの更新監視と互換性チェック一覧（長めの固定ページ題名テスト）',
    summary: '更新候補の監視結果です。',
    createdAt: ago(60 * 24 * 30),
    updatedAt: ago(60 * 28),
    automationName: '依存監視',
    htmlPath: '/tmp/sample-deps.html',
    status: 'open',
    read: true,
    stale: '最後の実行で更新されていません',
    past: false
  },
  {
    id: 'sample-decision-long',
    bot: 'SampleBot',
    kind: 'decision',
    title: '連携サービスの構成比較（AuthService・BillingAPI・NotificationHub・SearchEngine の見直し案）',
    summary: '4 つの連携サービスの責務分担を整理しました。\n案 A の段階移行をおすすめします。方針を選んでください。',
    createdAt: ago(45),
    item: 42,
    htmlPath: '/tmp/sample-decision.html',
    status: 'open',
    read: false,
    past: false,
    questions: [
      {
        id: 'plan',
        text: 'どの移行方針で進めますか',
        options: [
          { id: 'A', label: '段階移行', recommended: true },
          { id: 'B', label: '一括切り替え' }
        ]
      }
    ]
  },
  {
    id: 'sample-design-1',
    bot: 'DesignBot',
    kind: 'design',
    title: '通知設定画面のレイアウト案とモバイル幅での折り返し確認',
    summary: '狭い幅でも一覧と操作ボタンがぶつからない配置にしました。\n気になるところがあればコメントください。',
    createdAt: ago(60 * 5),
    item: 38,
    htmlPath: '/tmp/sample-design.html',
    status: 'open',
    read: true,
    past: false
  },
  {
    id: 'sample-report-1',
    bot: 'ReportBot',
    kind: 'report',
    title: '今週のビルド時間とキャッシュ効率の計測レポート',
    summary: 'CI の平均実行時間を 22% 短縮できました。\n残るボトルネックを整理しています。',
    createdAt: ago(60 * 26),
    url: 'https://example.com/sample-report',
    status: 'open',
    read: false,
    past: false
  }
]

const englishItems: Item[] = [
  { id: 'living-en-board', bot: 'SampleBot', kind: 'living', title: 'Progress this week', createdAt: ago(60 * 24 * 10), updatedAt: ago(18), automationName: 'Progress summary', htmlPath: '/tmp/a.html', status: 'open', read: false, past: false },
  { id: 'living-en-deps', bot: 'WatchBot', kind: 'living', title: 'Dependency updates and compatibility', createdAt: ago(60 * 24 * 30), updatedAt: ago(60 * 28), automationName: 'Dependency watch', htmlPath: '/tmp/b.html', status: 'open', read: true, stale: translator('en')('staleNotUpdated'), past: false },
  { id: 'en-decision', bot: 'SampleBot', kind: 'decision', title: 'How to migrate the connected services', summary: 'Four services are compared.\nOption A, a gradual move, is recommended.', createdAt: ago(45), item: 42, htmlPath: '/tmp/c.html', status: 'open', read: false, past: false, questions: [{ id: 'plan', text: 'Which plan?', options: [{ id: 'A', label: 'Gradual', recommended: true }, { id: 'B', label: 'All at once' }] }] },
  { id: 'en-answered', bot: 'DesignBot', kind: 'design', title: 'Notification settings layout', summary: 'The list and buttons fit narrow widths.', createdAt: ago(60 * 5), item: 38, htmlPath: '/tmp/d.html', status: 'answered', read: true, past: false, questions: [{ id: 'q', text: 'OK?', options: [{ id: 'A', label: 'Yes' }, { id: 'B', label: 'No' }] }], answeredAt: ago(9), delivery: { ok: false, at: ago(9), error: 'offline' } }
]

export default defineCheck({
  english: { requests: { 'inbox.list': { items: englishItems, errors: [], language: 'en' } } },
  fresh: { requests: { 'inbox.list': { items: [], errors: [], language: 'ja' } } },
  sample: { requests: { 'inbox.list': { items: sampleItems, errors: [], language: 'ja' } } },
  livingOnly: { requests: { 'inbox.list': { items: sampleItems.filter((item) => item.kind === 'living'), errors: [], language: 'ja' } } },
  incomingOnly: { requests: { 'inbox.list': { items: sampleItems.filter((item) => item.kind !== 'living'), errors: [], language: 'ja' } } }
})
