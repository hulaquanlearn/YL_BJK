# 消防已点检记录显示实际识别核对内容（2026-11-18）

用户指出已点检里的“识别记录”只有一个时间，没有查看意义；进一步明确应显示没有正确识别的项目。本轮已同步App共用页面，保持V1.9.10。重新进入消防点检即可加载，无需新APK；无正式部署包、小程序上传或Git提交推送。

## 问题与最终行为

旧App凭证只要识别时间与登记时间格式化后不同，就增加“识别记录”折叠项；正常拍照识别后再确认保存天然相差数秒，因此常出现仅有时间的无效内容。同时，检查网格虽标注人工确认，折叠区未展示具体未确认项目的原始识别与人工结果。

本轮产品只修改src/app/AppFireRecordEvidence.vue：取消折叠区识别时间行，人员和登记时间仍显示一份。有已保存的人工确认项时，显示“识别核对（N项）”，逐项列出名称、原识别状态、人工确认√正常/×异常以及原记录已有原因。原有√/×但可靠性不足的标作“未确认”；空白、模糊或未保留可确认符号的显示“未识别清楚”。原识别已确认正常的项目不混入此列表，检查总表仍保留全部六项及人工确认标记。

证据来自原记录checks中的manual_confirmation标记、recognizedMark、note与confirmation.checks中的originalMark/originalResult、最终result。支持pointSnapshot.recognition及record.recognition两种来源；兼容只保留人工标记或只保留确认明细的历史记录，按项目key去重。没有保存的核对来源不会根据最终√/×反推为识别失败，也不重新调用AI或回写历史。

没有人工确认项但存在编号、位置或登记月份与任务月份差异时，继续提供“核对信息”；这些真实差异不因去掉时间一起丢失。没有补充信息时不生成空入口。网页管理端完整原始凭证继续保留，异常整改、照片预览与权限不变；小程序和Android原生源码检索未发现独立的同名展示实现，App随共享页面更新生效。

## 验证与隔离

- 68项相关前端回归全部通过，包括原识别不同于最终结果、未识别项目过滤、确认明细回退、同秒/相差数秒/缺失识别时间均不单独显示折叠区、月份差异、照片与六项检查保持。生产构建成功，保留既有大分块提示。
- 首次扩大到全部消防测试时74项中73通过、1项失败：test/fire-inspection.test.mjs第13行仍期望工作入口为/fire-inspection，工作区另一项维修记录修改已返回/maintenance-records。该文件不导入本轮凭证组件，本轮未改该导航及其测试；记录原始失败，未把它写成全量通过，亦未发布其他任务的导航改动。用户随后补充需求后的最终相关68项测试单独通过。
- 37项实际候选成品检查通过，覆盖390×844 Android触摸/App浏览器仿真的正常记录、两项人工确认、仅编号/位置差异，以及1280×900桌面原凭证；浏览器页面错误0，照片一份、六项总结果保持，弹窗与页面无横向溢出。使用本机既有8534入口，只在当前测试浏览器内路由合成消防API及候选静态资源，没有改动或停止其他任务的预览进程。未用真实生产账号、调用实际AI或进行原生模拟器/用户真机验收。
- 基于当前生产1066份网页清单，仅替换AppFireRecordEvidence编译组件及该组件的CSS；闭包引用映射到已核对的生产Vue/照片组件。反向替换确认其余消防代码字节保持，其他业务只更新资源缓存引用。未混入维修记录、导航及其他工作区未提交修改，先前AGV说明等已部署内容保留。

记录：[相关回归](validation/20261118/fire-recognition-details/related-tests.log)、[首次扩大范围测试](validation/20261118/fire-recognition-details/fire-tests.log)、[成品检查](validation/20261118/fire-recognition-details/isolated-browser-result.json)、[范围](validation/20261118/fire-recognition-details/scope.json)、[部署](validation/20261118/fire-recognition-details/deployment-result.json)。截图：[正常无空入口](validation/20261118/fire-recognition-details/app-normal.png)、[原识别与人工结果](validation/20261118/fire-recognition-details/app-manual.png)、[实际差异](validation/20261118/fire-recognition-details/app-metadata.png)、[桌面原凭证](validation/20261118/fire-recognition-details/desktop-normal.png)。截图全部为合成资料。

## 上线与恢复

服务器14277项核验通过：32份JS/HTML更新、31份旧JS退出活动目录，1066份有效网页哈希一致。119份API/依赖描述与2347份原私有配置/上传文件保持，数据库connected；公网页面和更新JS哈希一致，匿名敏感API仍401。API/网页PM2进程与PID、网页运行器及Android更新清单保持，无服务重启、SQL或业务数据写入。

完整上一版：/opt/spare-parts/rollback/fire-recognition-details-20261118/web-dist-before，配套manifest.json、RESTORE.json。恢复前核对本项目及后续发布，先将当前有效网页移入新的项目私有回收目录，再恢复完整上一版并验证公网资源、健康及鉴权，不能覆盖后续发布。

服务器部署暂存已可恢复移到/opt/spare-parts/recycle-bin/fire-recognition-details-20261118-staging-final，RECYCLE.json记录原路径和恢复方法。活动数据、照片、配置及必要回滚保留，未永久删除。候选成品、构建、基线、源码快照及核验脚本保存在.local/fire-recognition-details-20261118。共享8534服务由另一任务占用，已确认项目命令，沿用并保留，未另开端口。

本机本任务3项冗余中间构建、构建临时目录及失败脚本截图共218247472字节已移入Windows系统回收站，未永久删除或清空回收站；最终成品、原始基线、成功截图及必要回滚保留。[本地回收清单](validation/20261118/fire-recognition-details/local-cleanup.json)。
