const FORK_REVISION_SUFFIX = /-fabianfork\.\d+$/;

/**
 * 去掉 fork 修订后缀，取得上游基线版本。
 * 上游更新检测和上游下载链接只按基线版本比较，不能把 fork 修订当成预发布版本。
 */
export function getUpstreamBaselineVersion(version: string): string {
  return version.replace(FORK_REVISION_SUFFIX, '');
}
