<template>
  <div class="knowledge-page">
    <div v-if="!appAssistantPage" class="knowledge-layout">
      <aside v-if="!nativeAndroid" class="knowledge-sidebar knowledge-library-rail" aria-label="知识分类">
        <KnowledgeNavigation :navigation="navigation" :library="filters.library" :category="filters.category" :family="filters.referenceFamily" :counts="categories" :views="stats.views" :can-manage="isAdmin" :can-configure="canMaintain" :own-fault-only="ownFaultOnly" @select="selectNavigation" @configure="loadNavigationOptions" @updated="navigationUpdated">
          <template #options><section v-loading="navigationOptionsLoading"><el-alert v-if="navigationOptionsError" :title="navigationOptionsError" type="error" :closable="false"/><p class="stage-tip">本页工序与标签按各自的新增、保存按钮立即生效，不使用“保存入口与分类”。</p>
      <el-select v-model="stageWorkshopCode" :disabled="!isAdmin" style="width:100%;margin-bottom:12px" @change="loadManagerData"><el-option v-for="item in managerWorkshops" :key="item.code" :label="item.name" :value="item.code"/></el-select>
      <template v-if="stageWorkshopCode!=='qu_making'">
      <h3 class="manager-heading">工序 / 区域</h3>
      <div class="stage-create"><el-input v-write v-model="newStage.name" maxlength="80" placeholder="新增工序或区域名称" @keyup.enter="addStage"/><el-input-number v-write v-model="newStage.sortOrder" :min="0" :max="99999"/><el-button v-write type="primary" :loading="stageSaving" @click="addStage">新增</el-button></div>
      <div class="stage-list">
        <div v-for="item in stageRows" :key="item.id" class="stage-row">
          <el-input v-write v-model="item.name" maxlength="80"/>
          <el-input-number v-write v-model="item.sortOrder" :min="0" :max="99999"/>
          <el-switch v-write v-model="item.enabled" inline-prompt active-text="启用" inactive-text="停用"/>
          <el-button v-write :loading="item.saving" @click="saveStage(item)">保存</el-button>
          <el-button v-if="!nativeAndroid" v-write type="danger" plain @click="deleteStage(item)">删除</el-button>
        </div>
      </div>
      <div class="stage-footer"><p class="stage-tip">停用后不会再出现在上传选择框中，已有资料的工序信息仍会保留。</p><el-button v-write type="primary" :loading="stageSaving" @click="saveAllStages">一键保存全部</el-button></div>
      </template>
      <el-divider />
      <div class="manager-section is-tags"><div><h3>常用标签</h3></div><div class="tag-create"><el-input v-write v-model="newTag" maxlength="60" placeholder="输入常用标签" @keyup.enter="addTag"/><el-button v-write type="primary" :loading="tagSaving" @click="addTag">新增标签</el-button></div></div>
      <div class="managed-tags"><el-tag v-write v-for="item in tagRows" :key="item.id" closable effect="plain" @close="removeTag(item)">{{ item.name }}</el-tag><el-empty v-if="!tagRows.length" :image-size="42" description="当前车间还没有常用标签"/></div>
          </section></template>
        </KnowledgeNavigation>
      </aside>
      <main class="knowledge-main">
        <section v-if="!nativeAndroid" class="knowledge-filter" aria-label="搜索知识">
          <el-input v-model="filters.search" clearable :placeholder="searchPlaceholder" @keyup.enter="search" @clear="search"><template #prefix><el-icon><Search /></el-icon></template></el-input>
          <el-select v-if="filters.library==='maintenance'" v-model="filters.faultField" aria-label="故障检索范围" @change="search"><el-option label="现象或原因" value="all"/><el-option label="按故障现象" value="symptom"/><el-option label="按故障原因" value="cause"/></el-select><el-select v-if="!ownFaultOnly" v-model="filters.workshopCode" placeholder="全部车间" @change="workshopChanged"><el-option label="全部车间" value=""/><el-option v-for="item in workshops" :key="item.code" :label="item.name" :value="item.code"/></el-select>
          <template v-if="filters.library==='parts'">
            <el-select v-model="filters.documentKind" clearable placeholder="全部文件类型" aria-label="文件类型" @change="search"><el-option v-for="item in spareDocumentKinds" :key="item" :label="item" :value="item"/></el-select>
            <el-select v-model="filters.referenceManufacturer" filterable clearable placeholder="全部厂家" aria-label="厂家" @change="search"><el-option v-for="item in referenceManufacturers" :key="item" :label="item" :value="item"/></el-select>
          </template>
          <el-button :loading="loading" @click="search">查询</el-button><el-button v-if="appFilterCount || filters.search" text @click="reset">重置</el-button><el-button v-if="canUseAssistant" class="knowledge-ai-entry" text @click="openAssistant()"><el-icon><ChatDotRound /></el-icon>问 AI</el-button>
        </section>
        <div v-if="!nativeAndroid && filters.category" class="active-filters"><span>当前筛选</span><el-tag v-if="filters.category" closable @close="setCategory('')">{{ categoryDisplayLabel(filters.category) }}</el-tag></div>
        <section v-if="nativeAndroid" class="app-knowledge-tools" aria-label="查找知识">
          <nav v-if="!ownFaultOnly" class="app-library-tabs" aria-label="知识资料库">
            <button v-for="item in appEntries" :key="item.id" type="button" :aria-pressed="activeNavigationEntry?.id===item.id" @click="selectNavigation({entryId:item.id,source:item.source,category:'',family:''})">{{item.label}}</button>
          </nav>
          <form class="app-knowledge-search" @submit.prevent="search">
            <el-input v-model="filters.search" clearable :placeholder="searchPlaceholder" aria-label="搜索知识" @clear="search"><template #prefix><el-icon><Search /></el-icon></template></el-input>
            <el-button native-type="submit" :loading="loading">搜索</el-button>
          </form>
          <div class="app-knowledge-actions">
            <el-select v-if="filters.library==='maintenance'" v-model="filters.faultField" aria-label="故障检索范围" @change="search"><el-option label="现象或原因" value="all"/><el-option label="按故障现象" value="symptom"/><el-option label="按故障原因" value="cause"/></el-select>
            <el-button :aria-expanded="appFiltersOpen" aria-controls="app-knowledge-filters" @click="appFiltersOpen=!appFiltersOpen">筛选 <span v-if="appFilterCount" class="app-filter-count">{{appFilterCount}}</span></el-button>
            <el-button v-if="canUseAssistant" class="knowledge-ai-entry" @click="openAssistant()">问 AI</el-button>
          </div>
          <div v-show="appFiltersOpen" id="app-knowledge-filters" class="app-knowledge-filters">
            <label v-if="filters.library!=='parts'">分类<el-select :model-value="filters.category" aria-label="分类" placeholder="全部分类" @change="setCategory"><el-option label="全部分类" value=""/><el-option v-for="item in appCategories" :key="item.value" :label="item.label" :value="item.value"/></el-select></label>
            <label v-if="!ownFaultOnly">车间<el-select v-model="filters.workshopCode" aria-label="车间" placeholder="全部车间" @change="workshopChanged"><el-option label="全部车间" value=""/><el-option v-for="item in workshops" :key="item.code" :label="item.name" :value="item.code"/></el-select></label>
            <el-button @click="reset">清除筛选</el-button>
            <div v-if="filters.library==='parts'" class="app-spare-filters" aria-label="备件资料筛选"><el-select v-model="filters.referenceFamily" clearable placeholder="全部部件类别" @change="search"><el-option v-for="item in referenceFamilyOptions" :key="item.value" :label="item.label" :value="item.value"/></el-select><el-select v-model="filters.documentKind" clearable placeholder="全部文件类型" @change="search"><el-option v-for="item in spareDocumentKinds" :key="item" :label="item" :value="item"/></el-select><el-select v-model="filters.referenceManufacturer" filterable clearable placeholder="全部厂家" @change="search"><el-option v-for="item in referenceManufacturers" :key="item" :label="item" :value="item"/></el-select></div>
          </div>
        </section>
    <section class="knowledge-content">
      <div class="content-head"><div><strong>知识条目</strong><span>共 {{ total }} 条</span></div><div class="knowledge-view-controls"><el-radio-group v-model="entryView" size="small" aria-label="知识展示方式"><el-radio-button value="list">列表</el-radio-button><el-radio-button value="cards">卡片</el-radio-button></el-radio-group><el-button v-if="canReviewRepairs&&filters.library==='maintenance'" plain @click="reviewVisible=true">维修知识审核</el-button><el-button v-write="canEditAny" v-if="!nativeAndroid && ($showControl(canMaintain))" type="primary" @click="openCreate"><el-icon><Plus /></el-icon>新增知识</el-button></div></div>
      <div v-loading="loading" class="knowledge-grid" :class="{'is-list':entryView==='list'}">
        <article v-for="item in entries" :key="item.id" class="knowledge-card" tabindex="0" role="button" :aria-label="`查看${item.title}`" @click="openDetail(item)" @keydown.enter="openDetail(item)" @keydown.space.prevent="openDetail(item)">
          <div class="card-top"><span class="type-chip" :class="`is-${item.entryType}`"><el-icon><Document v-if="item.entryType==='document'"/><Warning v-else/></el-icon>{{ item.entryType==='document'?'资料文档':'故障知识' }}</span><span class="card-date">{{ formatDate(item.createdAt) }}</span></div>
          <h3>{{ item.title }}</h3>
          <section v-if="filters.library==='maintenance'" class="fault-result-preview">
            <p v-if="showFaultPreview(item)"><b>现象</b> {{ faultPreview(item).fault }}</p>
            <dl v-for="(pair,index) in faultPreview(item).pairs" :key="index">
              <dt>原因</dt><dd>{{pair.cause}}</dd>
              <dt>措施</dt><dd>{{pair.action || '待核'}}</dd>
            </dl>
          </section><p v-else-if="documentSummary(item)">{{ documentSummary(item) }}</p>
          <div class="card-meta"><span><el-icon><FolderOpened /></el-icon>{{ categoryDisplayLabel(item.referenceMetadata?.family || item.category,item) }}</span><span v-if="item.referenceMetadata?.manufacturer">{{item.referenceMetadata.manufacturer}} · {{item.referenceMetadata.documentKind}}</span><span v-if="item.processStage&&item.processStage!==item.category"><el-icon><Guide /></el-icon>{{ item.processStage }}</span><span v-if="item.equipmentName"><el-icon><SetUp /></el-icon>{{ equipmentSummary(item.equipmentName).name }}</span><span v-if="item.tags?.length" class="inline-tags"><el-tag v-for="tag in item.tags.slice(0,3)" :key="tag" size="small" effect="plain">{{ tag }}</el-tag></span></div>
          <footer><span v-if="item.uploadedByName">{{ item.uploadedByName }}</span><span><el-tag v-if="item.hasFile&&item.indexStatus==='failed'" size="small" :type="indexTagType(item.indexStatus)" effect="plain">{{ indexStatusLabel(item.indexStatus) }}</el-tag><el-icon><View /></el-icon>{{ item.viewCount }}<span v-if="item.hasFile" class="attachment-indicator"><el-icon><Paperclip /></el-icon>附件</span></span></footer>
        </article>
      </div>
      <el-empty v-if="!loading&&!entries.length" description="没有找到符合条件的知识" />
      <div v-if="total>filters.pageSize" class="knowledge-pagination"><el-pagination v-model:current-page="filters.page" :page-size="filters.pageSize" :total="total" layout="prev, pager, next" @current-change="load"/></div>
    </section>

      </main>
    </div>
    <section v-if="appAssistantPage" class="knowledge-assistant-dialog knowledge-assistant-page" aria-label="知识问答" :aria-busy="!assistantVisible">
      <div v-if="assistantVisible&&aiTurns.length" class="assistant-page-actions"><el-button class="assistant-new" text :disabled="aiLoading" @click="newAssistantConversation">新对话</el-button></div>
      <KnowledgeAssistantContent v-if="assistantVisible" v-model:question="aiQuestion" v-bind="assistantContentProps"
        @ask="askAssistant" @select-type="selectMaintenanceType" @open-evidence="openEvidenceSource" />
    </section>
    <el-dialog v-model="assistantVisible" v-if="!nativeAndroid" class="knowledge-assistant-dialog" modal-class="knowledge-assistant-overlay"
      title="知识问答" width="min(660px, 100vw)" :show-close="false" :before-close="leaveAssistant" align-center append-to-body destroy-on-close>
    <template #header="{close,titleId,titleClass}">
      <div class="assistant-heading">
        <button type="button" class="assistant-back" aria-label="返回" @click="close"><el-icon><ArrowLeft /></el-icon></button>
        <h2 :id="titleId" :class="titleClass">知识问答</h2>
        <el-button v-if="aiTurns.length" class="assistant-new" text :disabled="aiLoading" @click="newAssistantConversation">新对话</el-button>
      </div>
    </template>
    <KnowledgeAssistantContent v-model:question="aiQuestion" v-bind="assistantContentProps"
      @ask="askAssistant" @select-type="selectMaintenanceType" @open-evidence="openEvidenceSource" />
    </el-dialog>
    <el-dialog v-model="createVisible" class="knowledge-editor-dialog" :title="editingId?'编辑知识':'新增'+libraryLabel" width="min(1160px,96vw)" top="5vh" destroy-on-close :close-on-click-modal="!submitting" :close-on-press-escape="!submitting" :show-close="!submitting" :before-close="beforeEditorClose" @closed="resetForm">
      <div v-if="editingId" class="entry-type-switch"><button :class="{active:form.entryType==='document'}" :disabled="submitting" @click="form.entryType='document'"><el-icon><Document /></el-icon>资料文档</button><button :class="{active:form.entryType==='fault'}" :disabled="submitting" @click="form.entryType='fault'"><el-icon><Warning /></el-icon>故障知识</button></div>
      <el-form label-position="top" class="knowledge-editor-form" :disabled="submitting">
        <section class="knowledge-form-basics" aria-label="知识基本信息">
        <el-form-item label="所属车间 *"><el-select v-model="form.workshopCode" :disabled="!isAdmin" @change="formWorkshopChanged"><el-option v-for="item in editableWorkshops" :key="item.code" :label="item.name" :value="item.code"/></el-select></el-form-item>
        <div class="form-grid"><el-form-item label="标题 *"><el-input v-model="form.title" maxlength="200" show-word-limit/></el-form-item><el-form-item label="分类 *"><el-select v-model="form.category" :filterable="form.entryType!=='fault'" :allow-create="form.entryType!=='fault' && formCategorySource!=='parts'" default-first-option :placeholder="form.entryType==='fault'?'选择 AGV 或工作站':'选择或输入分类'"><el-option v-for="item in categoryOptions" :key="item.value" :label="item.label" :value="item.value"/></el-select></el-form-item></div>
        <div class="form-grid"><el-form-item v-if="form.workshopCode!=='qu_making'||form.entryType!=='fault'" label="工序 / 区域"><el-select v-model="form.processStage" clearable filterable placeholder="选择已配置的工序/区域"><el-option v-if="form.processStage&&!formStageAvailable()" :label="form.processStage+'（已停用，请重选或清空）'" :value="form.processStage" disabled/><el-option v-for="item in activeStages" :key="item.id" :label="item.name" :value="item.name"/></el-select></el-form-item><el-form-item label="设备型号"><el-input v-model="form.equipmentName" clearable maxlength="150" placeholder="填写设备型号（选填）"/></el-form-item></div>
        <el-form-item label="标签"><el-select v-model="form.tagList" multiple filterable allow-create default-first-option placeholder="可选已有标签，也可输入后回车新增临时标签" :reserve-keyword="false" @change="updateTags"><el-option v-for="tag in tagSuggestions" :key="tag" :label="tag" :value="tag"/></el-select></el-form-item>
        </section>
        <section class="knowledge-form-content" aria-label="知识内容与附件">
        <section v-if="form.category==='备件资料'" class="reference-metadata-editor" aria-label="备件资料分类与来源"><el-form-item label="适用范围"><el-select v-model="form.referenceMetadata.applicability"><el-option label="各车间通用资料" value="shared"/><el-option label="所属车间专用资料" value="workshop"/></el-select></el-form-item><div class="form-grid"><el-form-item label="部件类别"><el-select v-model="form.referenceMetadata.family"><el-option v-for="item in referenceFamilyOptions" :key="item.value" :label="item.label" :value="item.value"/></el-select></el-form-item><el-form-item label="文件类型"><el-select v-model="form.referenceMetadata.documentKind"><el-option v-for="item in spareDocumentKinds" :key="item" :label="item" :value="item"/></el-select></el-form-item></div><div class="form-grid"><el-form-item label="厂家"><el-input v-model="form.referenceMetadata.manufacturer" maxlength="100"/></el-form-item><el-form-item label="适用型号 / 系列"><el-select v-model="form.referenceMetadata.models" multiple filterable allow-create default-first-option placeholder="输入完整型号后回车"/></el-form-item></div><el-form-item label="原始来源链接"><el-input v-model="form.referenceMetadata.sourceUrl" maxlength="1500" placeholder="https://..."/></el-form-item><div class="form-grid"><el-form-item label="资料版本"><el-input v-model="form.referenceMetadata.documentVersion" maxlength="160"/></el-form-item><el-form-item label="参考页"><el-input v-model="form.referenceMetadata.sourcePages" maxlength="160" placeholder="例如 PDF第3页 / 印刷第39页"/></el-form-item></div><el-form-item label="资料核实状态"><el-select v-model="form.referenceMetadata.verification"><el-option v-for="(label,value) in referenceStatusLabels" :key="value" :label="label" :value="value"/></el-select></el-form-item><el-form-item label="已核实范围"><el-input v-model="form.referenceMetadata.verifiedScope" type="textarea" :rows="2" maxlength="2000"/></el-form-item><el-form-item label="未核实部位 / 版本或品牌差异"><el-input v-model="form.referenceMetadata.limitations" type="textarea" :rows="2" maxlength="2000"/></el-form-item></section>
        <template v-if="form.entryType==='document'">
          <el-form-item label="资料摘要"><el-input v-model="form.summary" type="textarea" :rows="3" maxlength="1000" show-word-limit placeholder="说明资料用途和适用范围，便于检索"/></el-form-item>
          <el-form-item v-if="editingId&&detail?.hasFile" label="附件显示名"><el-input v-model="form.originalFilename" maxlength="255"/><small class="field-help">可修正历史乱码文件名，必须保留原扩展名。</small></el-form-item>
          <el-form-item :label="editingId&&detail?.hasFile?'替换资料附件（可选）':'资料附件 *'"><el-upload v-write ref="uploadRef" class="knowledge-file-upload" v-model:file-list="uploadFiles" drag :auto-upload="false" :limit="1" :on-change="fileChanged" :on-remove="fileRemoved"><el-icon class="el-icon--upload"><UploadFilled /></el-icon><div class="el-upload__text">拖入文件，或<em>点击选择</em></div><template #tip><div class="el-upload__tip">Office、PDF、图片支持在线预览；CAD、压缩包等可查看文件信息并下载。</div></template></el-upload></el-form-item>
        </template>
        <div v-else class="knowledge-fault-fields">
          <el-form-item label="故障现象 *"><el-input v-model="form.faultSymptom" type="textarea" :rows="3" maxlength="4000" placeholder="描述时间、位置、表现、报警或异常参数"/></el-form-item>
          <el-form-item label="原因分析"><el-input v-model="form.faultCause" type="textarea" :rows="3" maxlength="4000" placeholder="填写已确认的直接原因和根本原因"/></el-form-item>
          <el-form-item label="维修措施 *" class="fault-solution"><el-input v-model="form.solution" type="textarea" :rows="4" maxlength="20000" placeholder="逐行填写。分原因时，用「### 原因：完整原因文字」起一组，下一行写措施"/></el-form-item>
          <el-form-item label="预防措施"><el-input v-model="form.preventiveAction" type="textarea" :rows="3" maxlength="4000" placeholder="填写点检、保养或工艺控制建议"/></el-form-item>
        </div>
        </section>
      </el-form>
      <el-progress v-if="submitting&&uploadProgress>0" :percentage="uploadProgress" :status="uploadProgress===100?'success':''" />
      <template #footer><el-button :disabled="submitting" @click="closeEditor">取消</el-button><el-button v-if="!nativeAndroid" v-write type="primary" :loading="submitting" @click="submit">{{ submitting ? `正在处理 ${uploadProgress}%` : (editingId?'保存修订':'提交知识') }}</el-button></template>
    </el-dialog>



    <el-dialog v-model="detailVisible" class="knowledge-detail-dialog" width="min(760px,94vw)" align-center append-to-body destroy-on-close @closed="detailRequest++;detailLoading=false" :title="detail?.title || detailTarget?.title || '资料详情'">
      <p v-if="detailLoading" role="status">正在加载资料…</p><div v-else-if="detailError" role="alert" class="knowledge-detail-error">{{detailError}}<el-button text @click="openDetail(detailTarget)">重试</el-button></div><div v-else-if="detail" class="knowledge-detail">
        <div v-if="detail.hasFile" class="detail-file">
          <el-icon><Document /></el-icon>
          <div class="detail-file-info">
            <strong>{{ detail.originalFilename }}</strong>
            <small>{{ formatSize(detail.fileSize) }}</small>
          </div>
          <div class="detail-file-actions">
            <el-button type="primary" @click="openPreview(detail)">在线阅读</el-button>
            <el-button plain :loading="downloading" @click="download(detail)"><el-icon><Download /></el-icon>下载</el-button>
          </div>
        </div>
        <template v-if="detail.entryType==='fault'"><FaultKnowledgeContent :content="faultKnowledgeContent({fault:detail.faultSymptom,cause:detail.faultCause,action:detail.solution})"
          :ask-causes="canAskCause(detail)" @ask-cause="cause=>openAssistant(detail,cause)"/><section v-if="detail.preventiveAction"><h3>预防措施</h3><div class="md-content" v-html="renderMd(knowledgeSection(detail.preventiveAction,'预防措施',false))"></div></section></template>
        <template v-else>
          <section v-if="documentSummary(detail)" class="detail-document-summary"><div class="md-content" v-html="renderMd(documentSummary(detail))"></div></section>
          <section v-if="!detail.hasFile && detail.contentText" class="detail-document-text"><div class="md-content" v-html="renderMd(detail.contentText)"></div></section>
        </template>
        <details v-if="detail.entryType==='fault'" class="fault-information">
          <summary>资料信息</summary>
          <dl>
            <div v-if="detail.category"><dt>分类</dt><dd>{{ categoryDisplayLabel(detail.category,detail) }}</dd></div>
            <div v-if="detail.processStage&&detail.processStage!==detail.category"><dt>工序</dt><dd>{{ detail.processStage }}</dd></div>
            <div v-if="detail.equipmentName"><dt>设备</dt><dd>{{ equipmentSummary(detail.equipmentName).name }}<details v-if="equipmentSummary(detail.equipmentName).vehicles.length"><summary>涉及车号（{{equipmentSummary(detail.equipmentName).vehicles.length}}）</summary>{{equipmentSummary(detail.equipmentName).vehicles.join('、')}}</details></dd></div>
            <div v-if="detail.tags?.length"><dt>标签</dt><dd>{{ detail.tags.join('、') }}</dd></div>
            <div v-if="detail.uploadedByName"><dt>上传人</dt><dd>{{ detail.uploadedByName }}</dd></div>
            <div v-if="detail.createdAt"><dt>上传时间</dt><dd>{{ formatTime(detail.createdAt) }}</dd></div>
            <div><dt>版本</dt><dd>V{{ detail.revisionNo || 1 }}</dd></div>
            <div><dt>查阅次数</dt><dd>{{ detail.viewCount ?? 0 }}</dd></div>
            <div v-if="detail.indexStatus === 'failed'"><dt>全文检索</dt><dd>暂不可用</dd></div>
          </dl>
        </details>
      </div>
      <template v-if="detail && (canAskEntry(detail) || detail.canEditFault || $showControl(detail.canEdit))" #footer>
        <div class="knowledge-detail-actions knowledge-fault-actions">
          <el-dropdown v-if="detail.canEditFault || $showControl(detail.canEdit)" trigger="click" @command="detailMore">
            <el-button :disabled="reindexing">更多<el-icon><ArrowDown /></el-icon></el-button>
            <template #dropdown><el-dropdown-menu>
              <el-dropdown-item command="history">修订历史</el-dropdown-item>
              <el-dropdown-item v-if="detail.canEdit&&detail.hasFile&&detail.indexStatus!=='ready'" command="index">重建全文索引</el-dropdown-item>
              <el-dropdown-item v-if="!nativeAndroid&&detail?.canDelete&&!isAdmin" command="delete" divided>删除资料</el-dropdown-item>
            </el-dropdown-menu></template>
          </el-dropdown>
          <span/>
          <el-button v-if="!nativeAndroid&&$showControl(detail.canEdit)" v-write="detail.canEdit" @click="openEdit(detail)">编辑资料</el-button>
          <el-button v-if="detail.canEditFault" plain type="primary" @click="faultEditor=detail">修订原因和措施</el-button>
          <el-button v-if="canAskEntry(detail)" type="primary" :disabled="aiLoading" @click="openAssistant(detail)"><el-icon><ChatDotRound /></el-icon>问 AI</el-button>
        </div>
      </template>
    </el-dialog>
    <KnowledgeFaultEditor v-if="faultEditor" :entry="faultEditor" @close="faultEditor=null" @saved="faultSaved"/>
    <KnowledgeMaintenanceReview v-if="reviewVisible" @close="reviewVisible=false" @view="viewReviewed" @updated="refreshKnowledge"/>
    <el-dialog v-model="historyVisible" title="修订历史" width="min(760px,94vw)"><el-alert :title="`当前版本 V${detail?.revisionNo||1}；下方是每次修改前自动保留的版本。`" type="info" :closable="false"/><div v-loading="historyLoading" class="revision-list"><article v-for="item in revisions" :key="item.revisionNo"><div><strong>V{{ item.revisionNo }} · {{ item.title }}</strong><small>{{ formatTime(item.createdAt) }} · {{ item.createdByName||'系统用户' }}<template v-if="item.originalFilename"> · {{ item.originalFilename }}</template></small><p v-if="item.changeSummary">{{ item.changeSummary }}</p></div><el-button v-write="detail?.canEdit" v-if="$showControl(detail?.canEdit)" plain @click="restoreRevision(item)">恢复为新版本</el-button></article><el-empty v-if="!historyLoading&&!revisions.length" :image-size="54" description="尚无历史修订"/></div></el-dialog>
    <el-dialog v-model="previewVisible" append-to-body class="knowledge-file-reader"
      :class="{ 'is-pdf-preview': previewKind === 'pdf', 'is-reader-fullscreen': previewFullscreen }"
      :title="previewItem?.originalFilename || '在线阅读'" width="min(1180px,96vw)" top="3vh"
      :fullscreen="previewFullscreen" destroy-on-close @close="closePreview">
      <el-alert v-if="previewNotice" :title="previewNotice" type="warning" :closable="false" show-icon />
      <div class="file-preview" :class="{ 'is-pdf': previewKind === 'pdf' }">
        <p v-if="previewLoading" class="preview-status" role="status">正在打开资料…</p>
        <p v-else-if="previewError" class="preview-status" role="alert">{{previewError}} <el-button text @click="openPreview(previewItem)">重试</el-button></p>
        <el-image v-else-if="previewKind === 'image'" :src="previewUrl" :preview-src-list="[previewUrl]" alt="资料预览，点击放大" fit="contain" preview-teleported />
        <video v-else-if="previewKind === 'video'" :src="previewUrl" controls />
        <audio v-else-if="previewKind === 'audio'" :src="previewUrl" controls />
        <PdfReader v-else-if="previewKind === 'pdf' && (previewLoadPdf || previewFile)" :file="previewFile" :load-file="previewLoadPdf"
          :fullscreen="previewFullscreen" allow-fullscreen @toggle-fullscreen="previewFullscreen = !previewFullscreen" />
        <iframe v-else-if="previewUrl" :src="previewUrl" title="资料在线预览" sandbox></iframe>
      </div>
      <template #footer>
        <template v-if="!previewFullscreen">
          <el-button v-if="canEditAny && previewItem" @click="openAssistant(previewItem)">问 AI</el-button>
          <el-button v-if="previewItem" @click="download(previewItem)">下载原文件</el-button>
        </template>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import FaultKnowledgeContent from '../components/FaultKnowledgeContent.vue'
import KnowledgeAssistantContent from '../components/knowledge/KnowledgeAssistantContent.vue'
import KnowledgeFaultEditor from '../components/knowledge/KnowledgeFaultEditor.vue'
import KnowledgeNavigation from '../components/knowledge/KnowledgeNavigation.vue'
import KnowledgeMaintenanceReview from '../components/knowledge/KnowledgeMaintenanceReview.vue'
import {equipmentSummary,faultKnowledgeContent} from '../utils/fault-knowledge-content.mjs'
import {isAppSurface} from '../app/surface.mjs'
import {isKnowledgeAssistantPage,returnFromKnowledgeAssistant} from '../utils/mobile-workspace.mjs'
import {useAppPullRefresh} from '../app/pull-refresh.mjs'
// The compact knowledge pages are shared by Android, iOS and phone web apps.
const nativeAndroid=isAppSurface()

import PdfReader, { warmPdfReader } from '../components/PdfReader.vue'
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch } from 'vue'
import {createKnowledgeNavigationState,navigationCategoryOptions,editorCategorySource,navigationCurrentEntry,navigationEntryOptions,navigationFilterOptions,navigationDisplayLabel,createKnowledgeOptionState} from '../utils/knowledge-navigation-state.mjs'
import {clientPlatform} from '../utils/client-platform.mjs'
import {spareDocumentFamilies,spareDocumentKinds,referenceStatusLabels,emptyReferenceMetadata} from '../utils/spare-documents.mjs'
import { ElMessage, ElMessageBox } from 'element-plus'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { marked } from 'marked'
import { knowledgeSection } from '../utils/knowledge-section.mjs'
import DOMPurify from 'dompurify'
import { chatKnowledgeAssistant, createKnowledgeEntry, createKnowledgeProcessStage, createKnowledgeTag, deleteKnowledgeEntry, deleteKnowledgeProcessStage, deleteKnowledgeTag, downloadKnowledgeFile, getKnowledgeEntries, getKnowledgeReferenceFacets, getKnowledgeEntry, getKnowledgeProcessStages, getKnowledgeRevision, getKnowledgeRevisions, getKnowledgeStats, getKnowledgeTags, previewKnowledgeFileResponse, reindexKnowledgeEntry, restoreKnowledgeRevision, saveKnowledgeProcessStages, updateKnowledgeEntry, updateKnowledgeProcessStage } from '../api'
import { canEditAnyWorkshop, getUser, getToken, clearSession, userWorkshopCode, isViewer } from '../auth'
import {maintenanceApi} from '../api-maintenance-records'
import {knowledgeFaultApi} from '../api/knowledge-fault'

marked.setOptions({ breaks: true, gfm: true })
const router=useRouter()
const entryView=ref('list'),assistantVisible=ref(false),appFiltersOpen=ref(false)
const appAssistantPage=computed(()=>nativeAndroid&&isKnowledgeAssistantPage(router.currentRoute.value))
let assistantReturnId,assistantOriginId,openingAssistantPage=false,lastAssistantPage=''
const detailLoading=ref(false),detailError=ref(''),detailTarget=ref(null)
let knowledgeDisposed=false,detailRequest=0,previewRequest=0,statsRequest=0
function renderMd(text) {
  if (!text) return ''
  return DOMPurify.sanitize(marked.parse(String(text)), {
    USE_PROFILES: { html: true }
  })
}

const knowledgeUser = getUser()
const isAdmin = knowledgeUser?.role === 'admin'
const knowledgeTechnician=knowledgeUser?.role==='viewer'&&['maintenance','manufacturer_maintenance'].includes(knowledgeUser.staffPosition)
const ownFaultOnly=knowledgeTechnician&&knowledgeUser.staffWorkshopCode==='raw_grain'
function maintenanceReviewAllowed(user){
  return user?.role==='admin'||user?.role==='qu_making'||
    user?.role==='viewer'&&user.staffWorkshopCode==='qu_making'&&['maintenance','manufacturer_maintenance'].includes(user.staffPosition)
}
const canReviewRepairs=maintenanceReviewAllowed(knowledgeUser)
const reviewVisible=ref(false),faultEditor=ref(null)
function faultSaved(result){
  if(detail.value?.id===faultEditor.value?.id) Object.assign(detail.value,result)
  faultEditor.value=null
}
function viewReviewed(item){reviewVisible.value=false;void openDetail(item)}
function refreshKnowledge(){void Promise.all([load(),loadStats()]).catch(()=>{})}
const canEditAny = canEditAnyWorkshop()
const canMaintain = !nativeAndroid && canEditAny
const workshops=[{code:'raw_grain',name:'原粮车间'},{code:'qu_making',name:'制曲车间'},{code:'brewing',name:'酿酒车间'}]
const ownWorkshop=userWorkshopCode()||'raw_grain'
const editableWorkshops=isAdmin?workshops:workshops.filter(item=>item.code===ownWorkshop)
const managerWorkshops=isViewer()?workshops:editableWorkshops
const loading=ref(false), submitting=ref(false), downloading=ref(false), createVisible=ref(false), detailVisible=ref(false), stageSaving=ref(false), uploadRef=ref()
const previewVisible=ref(false),previewLoading=ref(false),previewUrl=ref(''),previewFile=ref(null),previewKind=ref('document'),previewNotice=ref('')
const previewItem=ref(null),previewLoadPdf=ref(null),previewError=ref('')
let previewDownload
const previewFullscreen = ref(false)
const editingId=ref(''),historyVisible=ref(false),historyLoading=ref(false),reindexing=ref(false),revisions=ref([])
const aiQuestion=ref(''),aiLoading=ref(false),aiAnswer=ref(''),aiEvidence=ref([]),aiMessages=ref([]),aiContext=ref(null)
const aiTurns=ref([])
let aiTurnId=0,aiRequest=0
const assistantMode=ref('general'),maintenanceType=ref('')
const assistantContentProps=computed(()=>({context:aiContext.value,mode:assistantMode.value,maintenanceType:maintenanceType.value,turns:aiTurns.value,loading:aiLoading.value,renderMarkdown:renderMd}))
const canUseAssistant=computed(()=>filters.library==='maintenance'?maintenanceAssistantAllowed():canEditAnyWorkshop())
function maintenanceAssistantAllowed(){const user=getUser();return canEditAnyWorkshop()||user?.role==='viewer'&&['maintenance','manufacturer_maintenance'].includes(user.staffPosition)}
function canAskEntry(item){return item?.entryType==='fault'&&item.workshopCode==='qu_making'?maintenanceAssistantAllowed():canEditAnyWorkshop()}
function canAskCause(item){
  return item?.entryType==='fault'&&(item.workshopCode==='qu_making'?maintenanceReviewAllowed(getUser()):canEditAnyWorkshop())
}
function maintenanceEntryType(item,focused=false){
  if(item?.entryType!=='fault'||item.workshopCode!=='qu_making')return ''
  if(item.category==='AGV')return 'agv'
  if(item.category==='工作站')return 'electrical'
  if(focused)return /AGV|潜伏车|背负车|翻曲车|平衡重/i.test([item.title,item.category,item.equipmentName,item.tags].join(' '))?'agv':'electrical'
  const text=String(item.title||'')+' '+String(item.equipmentName||'')
  const agv=/AGV/i.test(text),electrical=/电气|电控|配电|PLC|变频器|断路器/i.test(text)
  return agv===electrical?'':agv?'agv':'electrical'
}
function maintenanceReference(item,type,focused=false){const id=String(item?.id||''),revision=Number(item?.revisionNo);return ['agv','electrical'].includes(type)&&maintenanceEntryType(item,focused)===type&&/^[1-9]\d*$/.test(id)&&Number.isSafeInteger(revision)&&revision>0?{id,revision}:undefined}
function clearAssistantState(){aiMessages.value=[];aiTurns.value=[];aiQuestion.value='';aiAnswer.value='';aiEvidence.value=[]}
function invalidateAssistant(){aiRequest++;aiLoading.value=false;assistantVisible.value=false;aiContext.value=null;assistantReturnId=undefined;assistantOriginId=undefined;lastAssistantPage='';clearAssistantState()}
function maintenanceTypeChanged(){const question=aiQuestion.value;aiRequest++;aiLoading.value=false;if(aiContext.value?.type!==maintenanceType.value)aiContext.value=null;clearAssistantState();restoreAssistantConversation();aiQuestion.value=question}
function selectMaintenanceType(type){
  if(aiLoading.value||type===maintenanceType.value)return
  maintenanceType.value=type
  maintenanceTypeChanged()
}
function assistantAuthChanged(){navigation.authChanged();optionState.clearAll();createVisible.value=false;resetForm();invalidateAssistant();if(previewVisible.value)previewVisible.value=false;if(appAssistantPage.value)returnFromKnowledgeAssistant(router)}
function assistantSessionKey(){const id=getUser()?.id;return id?'knowledge-chat:'+id+':'+(assistantMode.value==='maintenance'?'maintenance:'+maintenanceType.value+':':'')+(aiContext.value?aiContext.value.entryId+':'+aiContext.value.revisionNo:'library')+(aiContext.value?.cause?':cause:'+aiContext.value.cause:''):null}
function saveAssistantConversation(){
  try{const key=assistantSessionKey();if(!key||typeof sessionStorage==='undefined')return;let turns=aiTurns.value.filter(t=>!t.pending).slice(-20);let record={schema:1,at:Date.now(),messages:aiMessages.value,turns};while(JSON.stringify(record).length>500000&&turns.length>1){turns=turns.slice(1);record.turns=turns}sessionStorage.setItem(key,JSON.stringify(record))}catch{}
}
function restoreAssistantConversation(){
  try{
    const key=assistantSessionKey()
    if(!key||typeof sessionStorage==='undefined')return
    const saved=JSON.parse(sessionStorage.getItem(key)||'null')
    if(saved?.schema!==1||Date.now()-saved.at>86400000||!Array.isArray(saved.messages)||!Array.isArray(saved.turns))return
    aiTurns.value=saved.turns.filter(t=>typeof t.question==='string'&&typeof t.answer==='string'&&Array.isArray(t.evidence)).slice(-20)
      .map(t=>({...t,id:++aiTurnId,pending:false}))
    const previous=saved.messages.filter(m=>['user','assistant'].includes(m.role)&&typeof m.content==='string')
    const completed=aiTurns.value.filter(t=>t.answer&&t.answer!=='模型未返回答案'&&!t.error&&!t.degraded&&!t.restricted)
    aiMessages.value=(previous.length?previous:completed.flatMap(t=>[{role:'user',content:t.question},{role:'assistant',content:t.answer}])).slice(-12)
    const last=aiTurns.value.at(-1)
    aiAnswer.value=last?.answer||''
    aiEvidence.value=last?.evidence||[]
  }catch{}
}
function newAssistantConversation(){if(aiLoading.value)return;aiMessages.value=[];aiTurns.value=[];aiQuestion.value='';aiAnswer.value='';aiEvidence.value=[];saveAssistantConversation()}
const uploadProgress=ref(0), stageWorkshopCode=ref(ownWorkshop)
const entries=ref([]), total=ref(0), detail=ref(null), selectedFile=ref(null), uploadFiles=ref([])
const stats=reactive({total:0,documents:0,faults:0,views:0,categories:[]})
const libraries={maintenance:'维保知识',equipment:'设备资料',parts:'备件资料'}
const requestedLibrary=query=>ownFaultOnly||query.library===undefined?'maintenance':Object.hasOwn(libraries,query.library)?query.library:'equipment'
const activeNavigationEntry=computed(()=>navigationCurrentEntry({items:navigation.items.value,source:filters.library,activeId:navigation.activeId.value})||(!Array.isArray(navigation.items.value)?{id:filters.library,source:filters.library,label:libraries[filters.library]}:undefined))
const appEntries=computed(()=>navigationEntryOptions({items:navigation.items.value,libraries,ownFaultOnly}))
const libraryLabel=computed(()=>activeNavigationEntry.value?.label||libraries[filters.library])
const searchPlaceholder=computed(()=>filters.library==='maintenance'?'输入故障现象或原因':'搜索标题、设备或关键词')
function faultPreview(item){const preview=item?.faultPreview;return {fault:typeof preview?.fault==='string'?preview.fault:String(item?.faultSymptom||''),pairs:Array.isArray(preview?.pairs)?preview.pairs.slice(0,2).map(pair=>({cause:typeof pair?.cause==='string'?pair.cause:'',action:typeof pair?.action==='string'?pair.action:''})):[]}}
function showFaultPreview(item){
 const {fault}=faultPreview(item)
 return Boolean(fault && ![item.title,item.title?.split(/\s+-\s+/).at(-1)].includes(fault))
}
function documentSummary(item){
 const text=item.summary||''
 if(item.category!=='备件资料')return text
 return text
  .replace(/^已保留可读取的原始PDF与首页型号[；;]共\d+页。仅完成来源与型号归档。\s*/,'')
  .replace(/^尚未逐页独立复核全部参数[；;]具体选型、接线和安装须查看完整型号对应原图。\s*/,'')
  .trim()
}
const filters=reactive({search:String(router.currentRoute.value.query.search||'').slice(0,100),workshopCode:ownFaultOnly?'raw_grain':'',faultField:'all',type:requestedLibrary(router.currentRoute.value.query)==='maintenance'?'fault':'document',library:requestedLibrary(router.currentRoute.value.query),category:'',referenceFamily:'',referenceManufacturer:'',documentKind:'',page:1,pageSize:24})
const maintenanceCategories=['AGV','工作站']
const navigation=createKnowledgeNavigationState({ref,ownFaultOnly,getToken,getUser,clearSession,clientPlatform})
const editingCategory=ref(''),editingEntryType=ref('')
const referenceManufacturers=ref([])
const categories=ref([]), activeStages=ref([]), stageRows=ref([])
const tagSuggestions=ref([])
const tagRows=ref([]), newTag=ref(''), tagSaving=ref(false)
const newStage=reactive({name:'',sortOrder:100})
const knowledgeSession=()=>JSON.stringify([getToken(),getUser()])
let editorLoad=0
const optionState=createKnowledgeOptionState({getSession:knowledgeSession,isDisposed:()=>knowledgeDisposed,editorWorkshop:()=>form.workshopCode,managerWorkshop:()=>stageWorkshopCode.value,fetchStages:(...args)=>getKnowledgeProcessStages(...args),fetchTags:(...args)=>getKnowledgeTags(...args),
 publishStages:(rows,manage)=>{const mapped=rows.map(item=>({...item,enabled:item.status==='active',saving:false}));if(manage)stageRows.value=mapped;else activeStages.value=mapped.filter(item=>item.enabled)},
 publishTags:(rows,manage)=>{if(manage)tagRows.value=rows;else tagSuggestions.value=rows.filter(item=>item.status==='active').map(item=>item.name)}
})
function invalidateEditorOptions(){editorLoad++;optionState.clearEditor()}
function initialFormCategory(){const options=navigationCategoryOptions({items:navigation.items.value,source:filters.library,activeId:navigation.activeId.value});return options.some(item=>item.value===filters.category)?filters.category:options[0]?.value||''}
const emptyForm=()=>({workshopCode:filters.workshopCode||(isAdmin?'':ownWorkshop),entryType:filters.library==='maintenance'?'fault':'document',title:'',category:initialFormCategory(),referenceMetadata:emptyReferenceMetadata(),processStage:'',equipmentName:'',summary:'',tags:'',tagList:[],faultSymptom:'',faultCause:'',solution:'',preventiveAction:'',originalFilename:''})
const form=reactive(emptyForm())
const formCategorySource=computed(()=>editorCategorySource(filters.library,form.entryType,editingId.value?editingCategory.value:''))
const categoryOptions=computed(()=>navigationCategoryOptions({items:navigation.items.value,source:formCategorySource.value,activeId:navigation.activeId.value,legacy:editingId.value&&form.entryType===editingEntryType.value?editingCategory.value:''}))
watch(()=>form.entryType,()=>{if(!createVisible.value)return;const options=categoryOptions.value;if(!options.some(item=>item.value===form.category))form.category=options[0]?.value||''})
let editorBaseline='',editorCloseRequest=null
function editorSnapshot(){return JSON.stringify({...form,file:selectedFile.value?{name:selectedFile.value.name,size:selectedFile.value.size,lastModified:selectedFile.value.lastModified}:null})}
function editorDirty(){return createVisible.value&&editorSnapshot()!==editorBaseline}
function markEditorClean(){editorBaseline=editorSnapshot()}
async function approveEditorClose(){
  if(!createVisible.value)return true
  if(submitting.value){ElMessage.warning('正在提交知识，请等待处理完成后再离开');return false}
  if(!editorDirty())return true
  if(!editorCloseRequest)editorCloseRequest=ElMessageBox.confirm('内容尚未保存，离开后本次填写内容将丢失。是否放弃修改？','尚未保存',{type:'warning',confirmButtonText:'放弃修改',cancelButtonText:'继续编辑'}).then(()=>!submitting.value,()=>false).finally(()=>{editorCloseRequest=null})
  return editorCloseRequest
}
async function beforeEditorClose(done){if(await approveEditorClose()){invalidateEditorOptions();done()}}
async function closeEditor(){if(await approveEditorClose()){invalidateEditorOptions();createVisible.value=false}}
function beforeKnowledgeUnload(event){if(createVisible.value&&(submitting.value||editorDirty())){event.preventDefault();event.returnValue=''}}
onBeforeRouteLeave(approveEditorClose)
onBeforeUnmount(()=>{knowledgeDisposed=true;optionState.clearAll();navigation.dispose();invalidateAssistant();detailRequest++;closePreview();window.removeEventListener('auth-changed',assistantAuthChanged);window.removeEventListener('beforeunload',beforeKnowledgeUnload)})

async function loadStats(){
 const request=++statsRequest,workshopCode=filters.workshopCode,library=filters.library
 const result=await getKnowledgeStats({workshopCode:workshopCode||undefined,library})
 if(knowledgeDisposed||request!==statsRequest||workshopCode!==filters.workshopCode||library!==filters.library)return
 Object.assign(stats,result.data||{})
 const counts=result.data?.categories||[]
 categories.value=library==='maintenance'?maintenanceCategories.map(category=>({category,total:counts.find(item=>item.category===category)?.total||0})):counts
}
async function loadStages(includeDisabled=false,workshopCode=includeDisabled?stageWorkshopCode.value:form.workshopCode){return optionState.load('Stages',includeDisabled,workshopCode)}
async function loadTags(includeDisabled=false,workshopCode=includeDisabled?stageWorkshopCode.value:form.workshopCode){return optionState.load('Tags',includeDisabled,workshopCode)}
async function refreshManagedOptions(kind,workshopCode,session){
 if(knowledgeDisposed||session!==knowledgeSession())return false
 const tasks=[]
 if(stageWorkshopCode.value===workshopCode)tasks.push(optionState.load(kind,true,workshopCode))
 if(form.workshopCode===workshopCode)tasks.push(optionState.load(kind,false,workshopCode))
 await Promise.all(tasks)
 return !knowledgeDisposed&&session===knowledgeSession()
}
async function loadManagerData(){await Promise.all([loadStages(true),loadTags(true)])}
let loadToken=0
async function load(){const token=++loadToken;loading.value=true;try{const result=await getKnowledgeEntries({...filters,faultField:filters.library==='maintenance'?filters.faultField:undefined});if(knowledgeDisposed||token!==loadToken)return;entries.value=result.data||[];total.value=Number(result.total)||0}finally{if(token===loadToken)loading.value=false}}
const appCategories=computed(()=>navigationFilterOptions({items:navigation.items.value,source:filters.library,activeId:navigation.activeId.value,categories:categories.value,legacy:filters.category}))
const referenceFamilyOptions=computed(()=>navigationFilterOptions({items:navigation.items.value,source:'parts',activeId:navigation.activeId.value,families:spareDocumentFamilies}))
function categoryDisplayLabel(value,item){const source=item?(item.category==='备件资料'?'parts':item.entryType==='fault'?'maintenance':'equipment'):filters.library;return navigationDisplayLabel({items:navigation.items.value,source,activeId:navigation.activeId.value,value})}
async function navigationUpdated(){
 const previous=navigation.activeId.value,entry=appEntries.value.find(item=>item.id===previous&&item.source===filters.library)||appEntries.value.find(item=>item.source===filters.library)||appEntries.value[0]
 if(entry&&entry.source!==filters.library)return selectNavigation({entryId:entry.id,source:entry.source,category:'',family:''})
 navigation.activeId.value=entry?.id||''
 const allowed=new Set(navigationFilterOptions({items:navigation.items.value,source:filters.library,activeId:navigation.activeId.value}).map(item=>item.value))
 const invalidCategory=filters.category&&(filters.library==='parts'?filters.category!=='备件资料':!allowed.has(filters.category))
 const invalidFamily=filters.referenceFamily&&(filters.library!=='parts'||!allowed.has(filters.referenceFamily))
 if(previous!==navigation.activeId.value||invalidCategory||invalidFamily){Object.assign(filters,{category:'',referenceFamily:'',referenceManufacturer:'',documentKind:'',page:1});await Promise.all([load(),loadStats()])}
}
const appFilterCount=computed(()=>[filters.faultField!=='all'&&filters.faultField,filters.category,filters.workshopCode,filters.referenceFamily,filters.documentKind,filters.referenceManufacturer].filter(Boolean).length)
function setCategory(category){filters.category=category;filters.referenceFamily='';filters.referenceManufacturer='';filters.documentKind='';search()}
let navigationSelection=0
async function selectNavigation({source,category,family,entryId}){
  if(entryId)navigation.activeId.value=entryId
  const selection=++navigationSelection
  if(source!==filters.library)await setLibrary(source)
  if(selection!==navigationSelection||source!==filters.library||knowledgeDisposed)return
  Object.assign(filters,{category,referenceFamily:family,referenceManufacturer:'',documentKind:'',page:1})
  await load()
}
function applyLibrary(library){library=requestedLibrary({library});invalidateAssistant();reviewVisible.value=false;Object.assign(filters,{library,type:library==='maintenance'?'fault':'document',faultField:'all',category:'',referenceFamily:'',referenceManufacturer:'',documentKind:'',page:1});entries.value=[];total.value=0;Object.assign(stats,{total:0,documents:0,faults:0,views:0,categories:[]});categories.value=[]}
async function setLibrary(library){library=requestedLibrary({library});if(library===filters.library)return;applyLibrary(library);await Promise.all([load(),loadStats(),router.replace({query:{...router.currentRoute.value.query,library:library==='maintenance'?undefined:library,entryId:undefined,search:filters.search||undefined}})])}
function search(){filters.page=1;load()}
function reset(){Object.assign(filters,{search:'',workshopCode:ownFaultOnly?'raw_grain':'',type:filters.library==='maintenance'?'fault':'document',faultField:'all',category:'',referenceFamily:'',referenceManufacturer:'',documentKind:'',page:1,pageSize:24});Promise.all([load(),loadStats()])}
async function workshopChanged(){filters.page=1;filters.category='';await Promise.all([load(),loadStats()])}
async function openCreate(){
  if(submitting.value)return ElMessage.warning('正在提交知识，请稍后再打开编辑')
  const intent=++editorLoad,session=knowledgeSession()
  if(!navigation.items.value)await navigation.load()
  if(knowledgeDisposed||intent!==editorLoad||session!==knowledgeSession())return
  editingId.value='';editingCategory.value='';editingEntryType.value=''
  Object.assign(form,emptyForm())
  if(form.category==='备件资料'){const options=referenceFamilyOptions.value;form.referenceMetadata.family=options.some(item=>item.value===filters.referenceFamily)?filters.referenceFamily:options.find(item=>item.value===form.referenceMetadata.family)?.value||options[0]?.value||''}
  selectedFile.value=null;uploadFiles.value=[];uploadProgress.value=0;markEditorClean()
  createVisible.value=true
  if(!form.workshopCode){optionState.clearEditor();return}
  try{await Promise.all([loadStages(false,form.workshopCode),loadTags(false,form.workshopCode)])}catch{ /* 当前请求已清空失效建议，保留表单填写内容 */ }
}
async function openEdit(item){
  if(submitting.value)return ElMessage.warning('正在提交知识，请稍后再打开编辑')
  const intent=++editorLoad,session=knowledgeSession()
  editingId.value=String(item.id);editingCategory.value=item.category||'';editingEntryType.value=item.entryType||'document'
  Object.assign(form,emptyForm(),{
    workshopCode:item.workshopCode||ownWorkshop,entryType:item.entryType||'document',title:item.title||'',
    category:item.category||'',processStage:item.processStage||'',equipmentName:item.equipmentName||'',
    referenceMetadata:{...emptyReferenceMetadata(),...(item.referenceMetadata||{})},summary:item.summary||'',tags:(item.tags||[]).join(','),tagList:[...(item.tags||[])],
    faultSymptom:item.faultSymptom||'',faultCause:item.faultCause||'',solution:item.solution||'',
    preventiveAction:item.preventiveAction||'',originalFilename:item.originalFilename||''
  })
  selectedFile.value=null;uploadFiles.value=[];uploadProgress.value=0
  markEditorClean()
  await Promise.all([loadStages(false,form.workshopCode),loadTags(false,form.workshopCode)])
  if(!knowledgeDisposed&&intent===editorLoad&&session===knowledgeSession())createVisible.value=true
}
async function formWorkshopChanged(){invalidateEditorOptions();form.processStage='';form.equipmentName='';form.tagList=[];form.tags='';await Promise.all([loadStages(false,form.workshopCode),loadTags(false,form.workshopCode)])}
function rawFile(file){const value=file?.raw||file;return typeof Blob!=='undefined'&&value instanceof Blob?value:null}
function resetForm(){invalidateEditorOptions();editingCategory.value='';editingEntryType.value='';Object.assign(form,emptyForm());form.tagList=[];selectedFile.value=null;uploadFiles.value=[];uploadProgress.value=0;editingId.value='';uploadRef.value?.clearFiles();markEditorClean()}
function fileChanged(file,files=[]){
  const picked=rawFile(file)||rawFile(files.at(-1))
  if(!picked){selectedFile.value=null;uploadFiles.value=[];uploadRef.value?.clearFiles();return ElMessage.error('浏览器未能读取所选文件，请重新选择')}
  if(Number(picked.size)>500*1024*1024){ElMessage.warning('附件不能超过500MB');selectedFile.value=null;uploadFiles.value=[];uploadRef.value?.clearFiles();return}
  selectedFile.value=picked
  uploadFiles.value=files.slice(-1)
}
function fileRemoved(_file,files=[]){uploadFiles.value=files;selectedFile.value=rawFile(files.at(-1))}
const navigationOptionsLoading=ref(false),navigationOptionsError=ref('')
async function loadNavigationOptions(){stageWorkshopCode.value=ownWorkshop;navigationOptionsLoading.value=true;navigationOptionsError.value='';try{await loadManagerData()}catch{navigationOptionsError.value='工序与标签加载失败，请重新打开此页重试'}finally{navigationOptionsLoading.value=false}}
async function addStage(){if(!newStage.name.trim())return ElMessage.warning('请填写工序/区域名称');const workshopCode=stageWorkshopCode.value,session=knowledgeSession();stageSaving.value=true;try{await createKnowledgeProcessStage({workshopCode,name:newStage.name.trim(),sortOrder:newStage.sortOrder});if(!await refreshManagedOptions('Stages',workshopCode,session))return;newStage.name='';newStage.sortOrder=100;ElMessage.success('已新增')}finally{stageSaving.value=false}}
async function saveStage(item){if(!item.name.trim())return ElMessage.warning('名称不能为空');const workshopCode=stageWorkshopCode.value,session=knowledgeSession();item.saving=true;try{await updateKnowledgeProcessStage(item.id,{name:item.name.trim(),sortOrder:item.sortOrder,status:item.enabled?'active':'disabled'});if(await refreshManagedOptions('Stages',workshopCode,session))ElMessage.success('已保存')}finally{item.saving=false}}
async function saveAllStages(){const workshopCode=stageWorkshopCode.value,session=knowledgeSession();stageSaving.value=true;try{await saveKnowledgeProcessStages({workshopCode,items:stageRows.value.map(item=>({id:item.id,name:item.name.trim(),sortOrder:item.sortOrder,status:item.enabled?'active':'disabled'}))});if(await refreshManagedOptions('Stages',workshopCode,session))ElMessage.success('全部配置已保存')}finally{stageSaving.value=false}}
async function deleteStage(item){const workshopCode=stageWorkshopCode.value,session=knowledgeSession();try{const usageCount=Number(item.usageCount)||0;await ElMessageBox.confirm(`确认删除工序"${item.name}"？${usageCount>0?`该工序下有 ${usageCount} 条知识，删除后相关知识的工序字段将被清空。`:''}`,'删除工序',{type:'warning',confirmButtonText:'确认删除'});if(knowledgeDisposed||session!==knowledgeSession())return;await deleteKnowledgeProcessStage(item.id);if(await refreshManagedOptions('Stages',workshopCode,session))ElMessage.success('已删除')}catch{ /* 用户取消 */ }}
async function addTag(){if(!newTag.value.trim())return ElMessage.warning('请填写标签名称');const workshopCode=stageWorkshopCode.value,session=knowledgeSession();tagSaving.value=true;try{await createKnowledgeTag({workshopCode,name:newTag.value.trim()});if(!await refreshManagedOptions('Tags',workshopCode,session))return;newTag.value='';ElMessage.success('标签已新增')}finally{tagSaving.value=false}}
async function removeTag(item){const workshopCode=stageWorkshopCode.value,session=knowledgeSession();try{await ElMessageBox.confirm(`从可选标签中删除“${item.name}”？已有知识上的标签文字会保留。`,'删除标签',{type:'warning'});if(knowledgeDisposed||session!==knowledgeSession())return;await deleteKnowledgeTag(item.id);if(await refreshManagedOptions('Tags',workshopCode,session))ElMessage.success('标签已删除')}catch{/* 用户取消 */}}
function updateTags(val){form.tags=Array.isArray(val)?val.join(','):''}
function formStageAvailable(){return !form.processStage||(form.workshopCode==='qu_making'?(form.entryType==='fault'||['AGV','工作站','AGV运维'].includes(form.processStage)):activeStages.value.some(item=>item.name===form.processStage))}
async function submit(){
  if(submitting.value)return
  if(!canEditAny)return ElMessage.warning('当前账号不能提交知识')
  if(!editableWorkshops.some(item=>item.code===form.workshopCode))return ElMessage.warning('请选择知识所属车间')
  if(!form.title.trim()||!form.category.trim())return ElMessage.warning('请填写标题和分类')
  if(!formStageAvailable())return ElMessage.warning('所选工序/区域已停用或不存在，请重新选择或清空')
  const pickedFile=selectedFile.value||rawFile(uploadFiles.value.at(-1))||rawFile(uploadRef.value?.uploadFiles?.at(-1))
  if(form.entryType==='document'&&!pickedFile&&!(editingId.value&&detail.value?.hasFile))return ElMessage.warning('请选择资料附件')
  if(form.entryType==='fault'&&(!form.faultSymptom.trim()||!form.solution.trim()))return ElMessage.warning('请填写故障现象和维修措施')
  const data=new FormData();Object.entries(form).forEach(([key,value])=>{if(key==='tagList')return;data.append(key,key==='referenceMetadata'?JSON.stringify(value):value)});if(pickedFile)data.append('file',pickedFile,pickedFile.name||'knowledge-upload.bin')
  const intent=editorLoad,session=knowledgeSession();submitting.value=true;uploadProgress.value=0;try{const result=editingId.value?await updateKnowledgeEntry(editingId.value,data):await createKnowledgeEntry(data,event=>{if(event.total)uploadProgress.value=Math.min(99,Math.round(event.loaded*100/event.total))});if(knowledgeDisposed||intent!==editorLoad||session!==knowledgeSession())return;uploadProgress.value=100;ElMessage.success(result.msg||(editingId.value?'知识已修订':'知识已提交'));const changedId=editingId.value;createVisible.value=false;invalidateEditorOptions();await Promise.all([load(),loadStats()]);if(changedId){const refreshed=await getKnowledgeEntry(changedId);if(!knowledgeDisposed&&session===knowledgeSession()&&String(detail.value?.id)===String(changedId))detail.value=refreshed.data}}finally{submitting.value=false}
}
const isPdfAttachment = item => /\.pdf$/i.test(item?.originalFilename || '')
async function openDetail(item){if(!item?.id||detailLoading.value&&detailTarget.value?.id===item.id)return;const request=++detailRequest;detailTarget.value=item;detailVisible.value=true;detailLoading.value=true;detailError.value='';detail.value=null;try{const result=await getKnowledgeEntry(item.id);if(knowledgeDisposed||request!==detailRequest)return;detail.value=result.data;item.viewCount=detail.value.viewCount;if(isPdfAttachment(detail.value))void warmPdfReader().catch(()=>{})}catch(e){if(!knowledgeDisposed&&request===detailRequest)detailError.value=e.response?.data?.msg||'资料加载失败，请重试'}finally{if(request===detailRequest)detailLoading.value=false}}
async function download(item){downloading.value=true;try{const blob=await downloadKnowledgeFile(item.id);const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=item.originalFilename||'知识附件';document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url)}finally{downloading.value=false}}

function closePreview(){
  previewRequest++
  previewDownload?.abort()
  previewDownload=undefined
  previewLoading.value=false
  previewFullscreen.value=false
  if(previewUrl.value)URL.revokeObjectURL(previewUrl.value)
  previewUrl.value=''
  previewFile.value=null
  previewLoadPdf.value=null
  previewItem.value=null
  previewError.value=''
  previewNotice.value=''
}
function previewKindFor(blob){const type=String(blob?.type||'').toLowerCase();if(type.includes('pdf'))return'pdf';if(type.startsWith('image/'))return'image';if(type.startsWith('video/'))return'video';if(type.startsWith('audio/'))return'audio';return'document'}
async function openPreview(item){
  if(!item?.id || (previewLoading.value || previewLoadPdf.value) && previewItem.value?.id===item.id)return
  closePreview()
  const request=previewRequest
  const current=()=>!knowledgeDisposed&&request===previewRequest
  previewItem.value=item
  const pdf=isPdfAttachment(item)
  previewKind.value=pdf?'pdf':'document'
  const load=async signal=>{
    const result=await previewKnowledgeFileResponse(item.id,signal)
    if(current()){
      const encoded=result.headers?.['x-preview-notice']||''
      try{previewNotice.value=decodeURIComponent(encoded)}catch{previewNotice.value=String(encoded)}
    }
    return result.blob
  }
  if(pdf){
    // Hand the protected URL to PDF.js rather than waiting for a complete Blob.
    // Every byte-range request still passes through the API's permission checks.
    previewLoadPdf.value=async()=>({url:`/api/knowledge/${encodeURIComponent(item.id)}/preview`,httpHeaders:{Authorization:`Bearer ${getToken()}`}})
    previewVisible.value=true
    return
  }
  const controller=new AbortController()
  previewDownload=controller
  previewLoading.value=true
  previewVisible.value=true
  try{
    const blob=await load(controller.signal)
    if(!current())return
    previewKind.value=previewKindFor(blob)
    if(previewKind.value==='pdf')previewFile.value=blob
    else previewUrl.value=URL.createObjectURL(blob)
  }catch(e){if(current())previewError.value=e.response?.data?.msg||'资料预览失败，请重试或下载原文件'}
  finally{if(current()){previewLoading.value=false;previewDownload=undefined}}
}
async function openAssistant(item=null,cause='',restoring=false){
  if(aiLoading.value)return ElMessage.warning('请等待当前问题回答完成')
  if(cause&&!restoring&&!canAskCause(item))return ElMessage.warning('当前账号不能使用此知识问答')
  const request=++aiRequest,owner=getToken(),ownerId=getUser()?.id
  let verified=null
  if(item){try{const result=await getKnowledgeEntry(item.id);if(knowledgeDisposed||request!==aiRequest||owner!==getToken()||ownerId!==getUser()?.id)return;verified=result.data}catch(e){if(!knowledgeDisposed&&request===aiRequest&&owner===getToken()&&ownerId===getUser()?.id)ElMessage.warning(e.response?.data?.msg||'无法核对条目，请重试');return}}
  const mode=verified?(verified.entryType==='fault'&&verified.workshopCode==='qu_making'?'maintenance':'general'):(filters.library==='maintenance'?'maintenance':'general')
  if(!(mode==='maintenance'?maintenanceAssistantAllowed():canEditAnyWorkshop()))return ElMessage.warning('当前账号不能使用此知识问答')
  const focused=Boolean(cause)
  if((focused&&!canAskCause(verified))||((focused||restoring&&item?.revisionNo)&&
    (String(verified?.id)!==String(item.id)||Number(verified?.revisionNo||1)!==Number(item.revisionNo)))){
    return ElMessage.warning('该条目已更新，请重新打开故障详情后提问')
  }
  const filterType=filters.category==='AGV'?'agv':filters.category==='工作站'?'electrical':''
  const type=mode==='maintenance'?(verified?maintenanceEntryType(verified,focused):filterType||(!aiContext.value?maintenanceType.value:'')):''
  const reference=mode==='maintenance'?maintenanceReference(verified,type,focused):undefined
  const next=mode==='maintenance'?(reference?{entryId:reference.id,revisionNo:reference.revision,title:verified.title,type}:null):(verified?{entryId:Number(verified.id),revisionNo:Number(verified.revisionNo||1),title:verified.originalFilename||verified.title}:null)
  if(focused){
    if(!next)return ElMessage.warning('无法核对条目版本，请重新打开故障详情后提问')
    next.cause=cause
  }
  const changed=assistantMode.value!==mode||maintenanceType.value!==type||aiContext.value?.entryId!==next?.entryId||aiContext.value?.revisionNo!==next?.revisionNo||aiContext.value?.cause!==next?.cause
  if(changed)clearAssistantState()
  assistantMode.value=mode;maintenanceType.value=type;aiContext.value=next
  if(nativeAndroid&&!appAssistantPage.value){
    const from=router.currentRoute.value
    const assistantEntry=verified?{ entryId:verified.id, revisionNo:Number(verified.revisionNo||1), cause:next?.cause||'', ownerId }:null
    openingAssistantPage=true
    try{
      const failure=await router.push({query:{...from.query,assistant:'1'},state:{knowledgeAssistantBack:from.fullPath,knowledgeAssistantEntry:assistantEntry}})
      if(failure||!appAssistantPage.value)return
    }finally{openingAssistantPage=false}
    if(knowledgeDisposed||request!==aiRequest||owner!==getToken()||ownerId!==getUser()?.id)return
  }
  if(appAssistantPage.value){lastAssistantPage=router.currentRoute.value.fullPath;assistantOriginId=verified?.id}
  detailVisible.value=false;previewVisible.value=false;assistantVisible.value=true
  if(!aiTurns.value.length)restoreAssistantConversation()
}
function leaveAssistant(done){
  const entryId=aiContext.value?.entryId
  done()
  if(entryId)void openDetail({id:entryId})
}
async function openEvidenceSource(item){
  if(item.sourceType==='knowledge'){
    if(appAssistantPage.value){assistantReturnId=item.sourceId;returnFromKnowledgeAssistant(router)}
    else{assistantVisible.value=false;await openDetail({id:item.sourceId})}
    return
  }
  if(item.sourceType==='part'&&/^[1-9]\d*$/.test(String(item.sourceId))){
    assistantVisible.value=false
    await router.push({path:'/inventory',query:{inventoryId:String(item.sourceId)}})
  }
}
async function askAssistant(){
  const question=aiQuestion.value.trim(),cause=aiContext.value?.cause;if((!question&&(!cause||aiTurns.value.length))||aiLoading.value)return
  const maintenance=assistantMode.value==='maintenance'
  if(!(maintenance?maintenanceAssistantAllowed():canEditAnyWorkshop()))return ElMessage.warning('当前账号不能使用此知识问答')
  if(maintenance&&!['agv','electrical'].includes(maintenanceType.value))return ElMessage.warning('请选择 AGV 或工作站')
  const owner=getToken(),ownerId=getUser()?.id,session=assistantSessionKey(),request=++aiRequest
  const isCurrent=()=>!knowledgeDisposed&&getToken()===owner&&getUser()?.id===ownerId&&request===aiRequest&&session===assistantSessionKey()
  aiLoading.value=true
  aiTurns.value=[...aiTurns.value,{id:++aiTurnId,question:question||'核对所选原因与对应措施',answer:'',evidence:[],pending:true,error:''}].slice(-20)
  const turn=aiTurns.value.at(-1)
  try{
    const history=aiMessages.value.slice(-10)
    const messages=[...history,{role:'user',content:turn.question}]
    const reference=aiContext.value?.type===maintenanceType.value?{id:String(aiContext.value.entryId),revision:aiContext.value.revisionNo,...(cause?{cause}:{})}:undefined
    const result=maintenance?await maintenanceApi.assess({type:maintenanceType.value,fault:question,...(reference?{reference}:{})},undefined,history)
      :cause?await knowledgeFaultApi.askCause(aiContext.value,question,history):await chatKnowledgeAssistant(messages,aiContext.value)
    if(!isCurrent())return
    const data=maintenance||cause?result:result.data
    turn.ai=data?.ai;turn.degraded=Boolean(data?.degraded);turn.restricted=Boolean(data?.restricted);turn.quota=data?.quota
    aiAnswer.value=data?.answer||'模型未返回答案';aiEvidence.value=Array.isArray(data?.evidence)?data.evidence:[]
    turn.answer=aiAnswer.value;turn.evidence=aiEvidence.value
    if(!data?.degraded&&!data?.restricted&&data?.answer){aiMessages.value=[...messages,{role:'assistant',content:aiAnswer.value}].slice(-12);aiQuestion.value=''}
  }catch(e){if(isCurrent())turn.error=e.response?.data?.msg||e.message||'请求失败，请稍后重试'}finally{turn.pending=false;if(isCurrent()){aiLoading.value=false;saveAssistantConversation()}}
}
function indexStatusLabel(value){return({ready:'全文可检索',pending:'内容处理中',empty:'无可提取文字',failed:'内容处理失败'}[value]||'内容处理中')}
function indexTagType(value){return value==='failed'?'danger':value==='empty'?'info':'warning'}
async function retryIndex(item){reindexing.value=true;try{const result=await reindexKnowledgeEntry(item.id);ElMessage.success(result.msg);const refreshed=await getKnowledgeEntry(item.id);detail.value=refreshed.data;await load()}finally{reindexing.value=false}}
async function openHistory(item){historyLoading.value=true;historyVisible.value=true;try{const result=await getKnowledgeRevisions(item.id);revisions.value=result.data||[]}finally{historyLoading.value=false}}
async function restoreRevision(item){await ElMessageBox.confirm(`将 V${item.revisionNo} 的文字、字段和附件恢复为新版本？当前版本仍会保留在历史中。`,'恢复历史版本',{type:'warning',confirmButtonText:'恢复为新版'});await getKnowledgeRevision(detail.value.id,item.revisionNo);const result=await restoreKnowledgeRevision(detail.value.id,item.revisionNo);ElMessage.success(result.msg);historyVisible.value=false;const refreshed=await getKnowledgeEntry(detail.value.id);detail.value=refreshed.data;await Promise.all([load(),loadStats()])}
async function removeEntry(item){await ElMessageBox.confirm(`确认彻底删除“${item.title}”吗？数据库记录和服务器附件都将删除，且无法恢复。`,'彻底删除知识',{type:'error',confirmButtonText:'彻底删除'});await deleteKnowledgeEntry(item.id);ElMessage.success('知识及附件已彻底删除');detailVisible.value=false;await Promise.all([load(),loadStats()])}
function detailMore(command){if(!detail.value)return;if(command==='history')openHistory(detail.value);if(command==='index')retryIndex(detail.value);if(command==='delete')removeEntry(detail.value)}
function formatDate(value){return String(value||'').slice(0,10)}
function formatTime(value){return String(value||'').replace('T',' ').slice(0,16)}
function formatSize(bytes){const value=Number(bytes)||0;if(value<1024)return `${value} B`;if(value<1024*1024)return `${(value/1024).toFixed(1)} KB`;return `${(value/1024/1024).toFixed(1)} MB`}
async function restoreAssistantPage(entryId){
  const saved=router.options.history.state?.knowledgeAssistantEntry
  const ownEntry=saved&&saved.ownerId!=null&&String(saved.ownerId)===String(getUser()?.id)&&/^[1-9]\d*$/.test(String(saved.entryId))&&Number.isSafeInteger(saved.revisionNo)&&saved.revisionNo>0
  const item=ownEntry?{id:saved.entryId,revisionNo:saved.revisionNo}:entryId?{id:entryId}:null
  await openAssistant(item,ownEntry&&typeof saved.cause==='string'?saved.cause:'',Boolean(ownEntry))
  if(!knowledgeDisposed&&appAssistantPage.value&&!assistantVisible.value){
    assistantReturnId=item?.id
    returnFromKnowledgeAssistant(router)
  }
}
function routeQueryChanged(query,previous={}){
  if(nativeAndroid&&previous.assistant==='1'&&query.assistant!=='1'){
    const entryId=assistantReturnId??(assistantVisible.value?assistantOriginId:undefined)??query.entryId
    assistantReturnId=undefined;assistantVisible.value=false
    if(entryId)void openDetail({id:entryId})
  }else if(query.entryId!==previous.entryId){
    if(query.entryId)void openDetail({id:query.entryId})
    else{detailRequest++;detailVisible.value=false;detailLoading.value=false}
  }
  const library=requestedLibrary(query),search=String(query.search||'').slice(0,100),changed=library!==filters.library
  if(changed)applyLibrary(library)
  if(changed||query.search!==previous.search){filters.search=search;filters.page=1;load();if(changed)loadStats()}
  if(appAssistantPage.value&&previous.assistant!=='1'&&!openingAssistantPage&&!assistantVisible.value){
    if(lastAssistantPage&&lastAssistantPage===router.currentRoute.value.fullPath){
      detailVisible.value=false;previewVisible.value=false;assistantVisible.value=true
    }else void restoreAssistantPage(query.entryId)
  }
}
watch(()=>router.currentRoute.value.query,routeQueryChanged)
useAppPullRefresh(()=>Promise.all([load(),loadStats()]),{
 blocked:()=>loading.value||assistantVisible.value||createVisible.value||detailVisible.value||previewVisible.value||reviewVisible.value||appFiltersOpen.value
})
onMounted(async()=>{void navigation.load();window.addEventListener('auth-changed',assistantAuthChanged);window.addEventListener('beforeunload',beforeKnowledgeUnload);try{
  const entryId=router.currentRoute.value.query.entryId
  if(appAssistantPage.value)void restoreAssistantPage(entryId)
  else if(entryId)void openDetail({id:entryId})
  const initial=[load(),loadStats()]
  if(!ownFaultOnly)initial.push(loadStages(false),loadTags(false),getKnowledgeReferenceFacets().then(result=>{if(!knowledgeDisposed)referenceManufacturers.value=result.data?.manufacturers||[]}))
  await Promise.all(initial)
}catch{ /* 全局请求拦截器已提示 */ }})
</script>

<style scoped>
#app .knowledge-sidebar.knowledge-library-rail {
  min-width: 0;
  padding: 9px;
  border-top: 1px solid var(--line);
}

.knowledge-library-navigator {
  display: grid;
  gap: 5px;
}

.knowledge-library-group + .knowledge-library-group {
  padding-top: 5px;
  border-top: 1px solid var(--line);
}

.knowledge-library-row {
  display: flex;
  align-items: center;
  gap: 4px;
  border-radius: 7px;
}

.knowledge-library-group.is-open > .knowledge-library-row {
  background: var(--brand-soft);
  color: var(--brand-dark);
}

.knowledge-library-navigator button {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.knowledge-library-navigator button:hover { background: var(--canvas); }
.knowledge-library-navigator button:focus-visible { outline: 2px solid var(--brand-dark); outline-offset: -2px; }
.knowledge-library-navigator button .el-icon { flex: none; }
.knowledge-library-navigator button span { overflow-wrap: anywhere; }

.knowledge-library-navigator .knowledge-library-button {
  flex: 1;
  min-height: 39px;
  padding: 7px 8px;
  font-size: 14px;
  font-weight: 650;
}

.knowledge-library-button > .el-icon { font-size: 12px; }
.knowledge-library-button[aria-expanded=true] > .el-icon { transform: rotate(90deg); }
.knowledge-library-navigator .knowledge-category-settings {
  justify-content: center;
  flex: none;
  width: 32px;
  height: 32px;
  margin-inline-end: 3px;
  font-size: 16px;
}

.knowledge-library-children {
  display: grid;
  gap: 3px;
  margin: 4px 0 5px 13px;
  padding-inline-start: 7px;
  border-inline-start: 1px solid var(--line);
}

.knowledge-library-navigator .knowledge-category-button {
  justify-content: space-between;
  min-height: 33px;
  padding: 5px 8px;
  color: var(--muted);
  font-size: 13px;
}

.knowledge-category-button b {
  flex: none;
  color: inherit;
  font-size: 12px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.knowledge-library-navigator .knowledge-category-button[aria-pressed=true] {
  background: var(--brand-soft);
  color: var(--brand-dark);
  font-weight: 650;
  box-shadow: inset 2px 0 0 var(--brand);
}

@media (max-width: 760px) {
  .knowledge-library-children { display: flex; flex-wrap: wrap; }
  .knowledge-library-navigator .knowledge-category-button { min-height: 36px; }
}
</style>

<style>

.app-knowledge-tools{display:grid;gap:10px;padding:12px;margin-bottom:12px;background:#fff;border:1px solid var(--line);border-radius:14px}
.app-library-tabs{display:flex;gap:18px;border-bottom:1px solid var(--line)}
.app-library-tabs button{min-height:40px;padding:0 2px;border:0;border-bottom:2px solid transparent;background:transparent;color:#5c7282;font:inherit;cursor:pointer}
.app-library-tabs button[aria-pressed=true]{border-bottom-color:#0c6e76;color:#0c6e76;font-weight:700}
.app-knowledge-search{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px}
.app-knowledge-search :deep(.el-input__wrapper),.app-knowledge-search>.el-button{min-height:44px}
.app-knowledge-search>.el-button{background:#0c6e76;border-color:#0c6e76;color:#fff}
.app-knowledge-actions{display:flex;justify-content:space-between;gap:8px}
.app-knowledge-actions>.el-button{min-height:38px;margin:0}
.app-knowledge-actions>.el-select{flex:1;min-width:0}
.app-knowledge-actions>.el-select .el-select__wrapper{min-height:38px}
.app-knowledge-actions>.el-button{flex:none;padding-inline:11px}
.fault-result-preview dl{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:baseline;gap:3px 8px}
.fault-result-preview dl dd{margin:0}
.app-filter-count{margin-left:4px;background:#e8f3f3;color:#0c6e76;padding:1px 5px;border-radius:8px}
.app-knowledge-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding-top:10px;border-top:1px solid var(--line)}
.app-knowledge-filters>label{display:grid;gap:4px;font-size:12px;color:#5c7282}
.app-knowledge-filters :deep(.el-select__wrapper),.app-knowledge-filters>.el-button{min-height:40px}
.app-knowledge-filters>.el-button{align-self:end}
.app-spare-filters{display:grid;grid-column:1/-1;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}

</style>

<style scoped>
.reference-metadata-editor{margin-bottom:16px;padding:14px;border:1px solid #dce9ed;border-radius:10px;background:#f7fafb}

.knowledge-page{--knowledge:#087f78;--knowledge-dark:#075f5b}.knowledge-hero{position:relative;overflow:hidden;display:flex;align-items:flex-end;justify-content:space-between;gap:24px;margin-bottom:18px;padding:30px;border-radius:22px;color:#effffd;background:linear-gradient(135deg,#073d46,#087f78 62%,#16a394);box-shadow:0 18px 45px rgba(8,127,120,.18)}.knowledge-hero:after{content:"";position:absolute;right:-60px;top:-100px;width:260px;height:260px;border:1px solid rgba(255,255,255,.12);border-radius:50%;box-shadow:0 0 0 38px rgba(255,255,255,.04),0 0 0 76px rgba(255,255,255,.03)}.knowledge-hero>div{position:relative;z-index:1}.knowledge-hero span{font-size:10px;font-weight:800;letter-spacing:.19em;color:#8ff5e7}.knowledge-hero h2{max-width:680px;margin:10px 0 8px;font-size:28px}.knowledge-hero p{margin:0;color:#b8e5df;font-size:13px}.hero-actions{display:flex;gap:10px}.ghost-button{color:#fff;border-color:rgba(255,255,255,.35);background:rgba(255,255,255,.1)}
.knowledge-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin-bottom:18px}.knowledge-metrics article{display:flex;align-items:center;gap:14px;padding:18px;border:1px solid var(--line);border-radius:16px;background:#fff}.metric-symbol{width:42px;height:42px;display:grid;place-items:center;border-radius:13px;font-size:20px}.metric-symbol.is-all{color:#0f766e;background:#ccfbf1}.metric-symbol.is-doc{color:#2563eb;background:#dbeafe}.metric-symbol.is-fault{color:#c2410c;background:#ffedd5}.metric-symbol.is-view{color:#7c3aed;background:#ede9fe}.knowledge-metrics strong,.knowledge-metrics small{display:block}.knowledge-metrics strong{font-size:22px}.knowledge-metrics small{margin-top:3px;color:var(--muted)}
.knowledge-filter{display:grid;grid-template-columns:minmax(260px,1.5fr) 150px 190px auto auto;gap:10px;margin-bottom:14px;padding:14px;border:1px solid var(--line);border-radius:16px;background:#fff}.knowledge-content{padding:16px;border:1px solid var(--line);border-radius:18px;background:#fff}.content-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}.content-head strong{font-size:16px}.content-head span{margin-left:8px;color:var(--muted);font-size:12px}.knowledge-grid{min-height:140px;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.knowledge-card{min-height:190px;display:flex;flex-direction:column;padding:14px;border:1px solid #e5e9ef;border-radius:14px;background:linear-gradient(180deg,#fff,#fbfcfd);cursor:pointer;transition:.2s ease}.knowledge-card:hover{transform:translateY(-2px);border-color:#85d8ce;box-shadow:0 10px 24px rgba(7,95,91,.1)}.card-top,.knowledge-card footer{display:flex;align-items:center;justify-content:space-between;gap:10px}.type-chip{display:inline-flex;align-items:center;gap:5px;padding:4px 8px;border-radius:999px;font-size:10px;font-weight:700}.type-chip.is-document{color:#1d4ed8;background:#eff6ff}.type-chip.is-fault{color:#b45309;background:#fff7ed}.card-date{color:#94a3b8;font-size:10px}.knowledge-card h3{margin:11px 0 6px;font-size:15px;line-height:1.4}.knowledge-card>p{display:-webkit-box;overflow:hidden;margin:0;color:#697386;font-size:11px;line-height:1.6;-webkit-box-orient:vertical;-webkit-line-clamp:2}.card-meta{display:flex;gap:8px;flex-wrap:wrap;margin-top:9px;color:#536174;font-size:10px}.card-meta span{display:flex;align-items:center;gap:4px}.tag-row{display:flex;gap:4px;flex-wrap:wrap;margin-top:8px}.knowledge-card footer{margin-top:auto;padding-top:9px;border-top:1px solid #eef0f4;color:#8893a4;font-size:10px}.knowledge-card footer span{display:flex;align-items:center;gap:4px}.knowledge-pagination{display:flex;justify-content:center;margin-top:16px}
.entry-type-switch{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:18px;padding:5px;border-radius:12px;background:#f2f5f7}.entry-type-switch button{display:flex;align-items:center;justify-content:center;gap:7px;padding:10px;border:0;border-radius:9px;color:#64748b;background:transparent;cursor:pointer}.entry-type-switch button.active{color:#087f78;background:#fff;box-shadow:0 4px 12px rgba(15,23,42,.08);font-weight:800}.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}.archive-button{width:100%;margin-top:24px}
.file-preview{height:min(78vh,900px);display:grid;place-items:center;overflow:auto;background:#eef1f4}.file-preview iframe{width:100%;height:100%;border:0;background:#fff}.file-preview>.el-image{width:100%;height:100%;min-height:0;cursor:zoom-in}
.stage-create,.stage-row{display:grid;grid-template-columns:minmax(220px,1fr) 130px 92px auto auto;gap:10px;align-items:center}.stage-create{padding-bottom:14px;border-bottom:1px solid var(--line)}.stage-list{max-height:420px;overflow:auto}.stage-row{padding:10px 0;border-bottom:1px solid #edf1f3}.stage-footer{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:14px}.stage-tip{margin:0;color:#7b8795;font-size:12px}.knowledge-filter{grid-template-columns:minmax(260px,1.5fr) 150px 150px 190px auto auto}
.field-help{display:block;margin-top:5px;color:#8a94a4;font-size:11px}.manager-heading,.manager-section h3{margin:0 0 8px;font-size:14px}.manager-section{display:flex;align-items:center;justify-content:space-between;gap:16px}.manager-section p{margin:0;color:#7b8795;font-size:12px}.manager-section.is-tags{align-items:flex-end}.tag-create{display:flex;gap:8px;width:min(390px,100%)}.managed-tags{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;padding:12px;border-radius:10px;background:#f7f9fb}.managed-tags .el-empty{width:100%;padding:5px 0}
@media(max-width:1150px){.knowledge-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.knowledge-filter{grid-template-columns:1fr 1fr 1fr auto auto}}
@media(max-width:760px){.knowledge-hero{align-items:stretch;flex-direction:column;padding:22px}.knowledge-hero h2{font-size:22px}.hero-actions{flex-wrap:wrap}.hero-actions .el-button{flex:1}.knowledge-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.knowledge-filter{grid-template-columns:1fr}.knowledge-grid{grid-template-columns:1fr}.form-grid,.stage-create,.stage-row{grid-template-columns:1fr}}
.md-content{line-height:1.8;color:#374151;word-break:break-word}.md-content :is(h1,h2,h3,h4){margin:14px 0 6px;color:#1d2b3a}.md-content h1{font-size:20px}.md-content h2{font-size:18px}.md-content h3{font-size:16px}.md-content p{margin:6px 0}.md-content ul,.md-content ol{margin:6px 0;padding-left:22px}.md-content li{margin:3px 0}.md-content code{background:#f1f5f9;padding:2px 5px;border-radius:4px;font-size:13px;color:#c41d4f}.md-content pre{background:#1d2b3a;color:#e2e8f0;padding:12px 14px;border-radius:8px;overflow-x:auto;margin:10px 0}.md-content pre code{background:transparent;color:inherit;padding:0}.md-content blockquote{border-left:3px solid #94a3b8;margin:8px 0;padding:4px 14px;color:#64748b;background:#f8fafc}.md-content a{color:#2563eb;text-decoration:underline}.md-content table{border-collapse:collapse;width:100%;margin:10px 0}.md-content th,.md-content td{border:1px solid #e3e8ef;padding:6px 10px;text-align:left}.md-content th{background:#f8fafc;font-weight:600}
.knowledge-view-controls{display:flex;align-items:center;gap:8px}.knowledge-card{min-height:0}.knowledge-card footer{margin-top:12px}.knowledge-card:focus-visible{outline:3px solid #0d9488;outline-offset:2px}.knowledge-grid.is-list{display:flex;flex-direction:column;gap:0;min-height:0}.is-list .knowledge-card{display:grid;grid-template-columns:130px minmax(0,1fr) 200px;gap:4px 16px;padding:12px 8px;border:0;border-bottom:1px solid #e5e9ef;border-radius:0;background:#fff;transition:background .15s}.is-list .knowledge-card:hover{transform:none;box-shadow:none;background:#f3faf8}.is-list .card-top{grid-column:1;grid-row:1/4;align-self:start;align-items:flex-start;flex-direction:column;gap:8px}.is-list h3{grid-column:2;grid-row:1;margin:0;font-size:14px;overflow-wrap:anywhere}.is-list .knowledge-card>p{grid-column:2;grid-row:2;-webkit-line-clamp:1;font-size:12px}.is-list .card-meta{grid-column:2;grid-row:3;margin:0;font-size:12px}.is-list .tag-row{grid-column:2;grid-row:4;margin:0}.is-list footer{grid-column:3;grid-row:1/5;align-self:center;align-items:flex-end;flex-direction:column;gap:8px;border:0;margin:0;padding:0;font-size:12px}.knowledge-card .card-date{font-size:12px}.knowledge-card .type-chip{font-size:11px}@media(min-width:1550px){.knowledge-grid:not(.is-list){grid-template-columns:repeat(4,minmax(0,1fr))}}@media(max-width:760px){.content-head{align-items:flex-start;gap:10px;flex-direction:column}.is-list .knowledge-card{grid-template-columns:1fr;gap:6px;padding:12px 0}.is-list .card-top{grid-column:1;grid-row:auto;flex-direction:row;justify-content:space-between;width:100%}.is-list h3,.is-list .knowledge-card>p,.is-list .card-meta,.is-list .tag-row,.is-list footer{grid-column:1;grid-row:auto}.is-list footer{flex-direction:row;align-items:center}}
.knowledge-hero{padding:18px 22px;min-height:0}.knowledge-hero>div>span{display:none}.knowledge-hero h2{font-size:23px;margin-top:0}.knowledge-hero p{margin-bottom:0}.knowledge-card .inline-tags{display:inline-flex;flex-wrap:wrap;gap:4px}.is-list .knowledge-card{padding:9px 8px}.is-list .card-meta{align-items:center}.knowledge-filter>*{min-width:0}@media(min-width:761px) and (max-width:1150px){.knowledge-filter{grid-template-columns:minmax(180px,2fr) repeat(3,minmax(100px,1fr))}.knowledge-filter>.el-button{margin:0}.knowledge-filter>.el-input{grid-column:1/-1}}
.detail-manage{display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:18px;padding-top:16px;border-top:1px solid var(--line)}.file-preview video{max-width:100%;max-height:100%;object-fit:contain}.file-preview audio{width:min(720px,90%)}.revision-list{display:grid;gap:8px;margin-top:14px;max-height:58vh;overflow:auto}.revision-list article{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:13px;border:1px solid #e3eaed;border-radius:11px;background:#fff}.revision-list strong,.revision-list small{display:block}.revision-list small{margin-top:4px;color:#7d8b96}.revision-list p{margin:5px 0 0;color:#536873;font-size:12px}@media(max-width:760px){.revision-list article{align-items:flex-start;flex-direction:column}}

.knowledge-layout{display:grid;grid-template-columns:210px minmax(0,1fr);gap:20px;align-items:start}.knowledge-sidebar{background:#fff;border:1px solid var(--line);border-radius:14px}.sidebar-foot{display:flex;align-items:center;gap:6px;margin-top:10px;padding:9px 8px 1px;border-top:1px solid var(--line);color:var(--muted);font-size:12px}.knowledge-main{min-width:0}.knowledge-filter{display:flex;align-items:center;flex-wrap:wrap;gap:8px;border-radius:12px;padding:12px;margin-bottom:12px}.knowledge-filter>.el-input{flex:1;min-width:180px}.knowledge-filter>.el-select{width:150px;flex:none}.knowledge-filter .el-button{margin:0}.knowledge-ai-entry{color:#087f83}.knowledge-view-controls{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.knowledge-view-controls>.el-button{margin:0}.active-filters{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 12px;font-size:12px;color:#7b8795}.knowledge-content{padding:18px 20px;border-radius:14px}.content-head{padding-bottom:14px;margin:0;border-bottom:1px solid #edf0f3}.content-head strong{font-size:14px}.is-list .knowledge-card{grid-template-columns:94px minmax(0,1fr) 112px;gap:7px 16px;padding:20px 2px}.is-list h3{font-size:16px;font-weight:600;line-height:1.5}.is-list .knowledge-card>p{font-size:13px;line-height:1.7;color:#7a8696}.is-list .card-meta{font-size:11px;color:#8995a2;gap:7px 12px}.is-list .card-meta .el-tag{font-size:10px;--el-tag-bg-color:#f8fafb;--el-tag-border-color:#e8edef;--el-tag-text-color:#74858c}.is-list footer{font-size:11px;color:#97a0ae}.knowledge-card .card-date{font-size:11px}.knowledge-card .type-chip{font-size:10px;padding:5px 7px}
@media(max-width:1100px){.knowledge-layout{grid-template-columns:180px minmax(0,1fr);gap:14px}.is-list .knowledge-card{grid-template-columns:94px minmax(0,1fr)}.is-list footer{grid-column:2;grid-row:4;flex-direction:row;align-items:center;justify-content:flex-start}}
@media(max-width:760px){.knowledge-layout{grid-template-columns:1fr}.knowledge-filter>.el-input{flex-basis:100%}.knowledge-filter>.el-select{flex:1;min-width:100px}.knowledge-content{padding:14px}.content-head{flex-direction:row;align-items:center;flex-wrap:wrap}.is-list .knowledge-card{grid-template-columns:1fr;padding:16px 0}.is-list .card-top{grid-column:1;grid-row:auto;flex-direction:row}.is-list h3,.is-list .knowledge-card>p,.is-list .card-meta,.is-list footer{grid-column:1;grid-row:auto}.is-list footer{justify-content:space-between}.knowledge-grid:not(.is-list){grid-template-columns:1fr}}
.is-list .knowledge-card{grid-template-columns:90px minmax(0,1fr) 150px;padding:14px 0}.is-list footer{min-width:0}.attachment-indicator{display:inline-flex;align-items:center;gap:3px;white-space:nowrap}@media(max-width:1100px){.is-list .knowledge-card{grid-template-columns:90px minmax(0,1fr)}}@media(max-width:760px){.is-list .knowledge-card{grid-template-columns:1fr}}

.is-list .fault-result-preview{grid-column:2;grid-row:2}.fault-result-preview{min-width:0;overflow-wrap:anywhere}.fault-result-preview dl{margin:8px 0;padding:8px;background:#f4f8f8;border-radius:8px}.fault-result-preview dt{font-size:13px;font-weight:600}.fault-result-preview dd{margin:5px 0 0;white-space:pre-line;font-size:13px;line-height:1.6}@media(max-width:760px){.knowledge-filter>*{min-width:0}.app-library-tabs{gap:12px}.knowledge-view-controls{flex-wrap:wrap}.is-list .fault-result-preview{grid-column:1;grid-row:auto}.fault-result-preview{width:100%}}
</style>

<style>
.knowledge-editor-dialog{display:flex;flex-direction:column;max-height:90vh;margin-bottom:0;padding:22px 24px;border-radius:16px}
.knowledge-editor-dialog .el-dialog__header{flex:none;margin:0;padding:0 32px 18px 0}
.knowledge-editor-dialog .el-dialog__body{min-height:0;overflow-y:auto;padding:0 2px;overscroll-behavior:contain}
.knowledge-editor-dialog .el-dialog__footer{flex:none;padding:16px 0 0;margin-top:6px;border-top:1px solid #edf0f3}
.knowledge-editor-dialog .entry-type-switch{max-width:440px;margin-bottom:20px}
.knowledge-editor-dialog .knowledge-editor-form{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:28px;align-items:start}
.knowledge-editor-dialog .knowledge-form-basics,.knowledge-editor-dialog .knowledge-form-content{min-width:0}
.knowledge-editor-dialog .knowledge-form-content{padding-left:28px;border-left:1px solid #e9edef}
.knowledge-editor-dialog .el-form-item{margin-bottom:16px}
.knowledge-editor-dialog .el-form-item__label{margin-bottom:6px;line-height:22px}
.knowledge-editor-dialog .el-form-item__content{min-width:0}
.knowledge-editor-dialog .el-select{width:100%}
.knowledge-editor-dialog .field-help,.knowledge-editor-dialog .el-upload__tip{line-height:1.6}
.knowledge-editor-dialog .knowledge-file-upload{width:100%}
.knowledge-editor-dialog .el-upload{width:100%}
.knowledge-editor-dialog .el-upload-dragger{padding:22px 12px}
.knowledge-editor-dialog .el-icon--upload{margin:0 0 10px;font-size:42px;line-height:1}
.knowledge-editor-dialog .knowledge-fault-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 14px}
.knowledge-editor-dialog .fault-solution,.knowledge-editor-dialog .knowledge-fault-fields>.el-form-item:last-child{grid-column:1/-1}
@media(max-width:760px){
  .knowledge-editor-dialog{padding:18px 16px}
  .knowledge-editor-dialog .knowledge-editor-form{grid-template-columns:1fr;gap:4px}
  .knowledge-editor-dialog .knowledge-form-content{padding:16px 0 0;border-left:0;border-top:1px solid #e9edef}
  .knowledge-editor-dialog .entry-type-switch{max-width:none}
  .knowledge-editor-dialog .knowledge-fault-fields{grid-template-columns:1fr}
}

</style>

<style>
.knowledge-detail-dialog.el-dialog{display:flex;flex-direction:column;max-height:88vh;max-height:88dvh;margin:auto!important;padding:0!important;border-radius:16px;overflow:hidden}
.knowledge-detail-error{color:#a12b24;font-size:13px}
.knowledge-detail-dialog>.el-dialog__header{flex:none;margin:0;padding:14px 52px 14px 18px!important;border-bottom:1px solid #edf0f3}
.knowledge-detail-dialog .el-dialog__title{display:block;font-size:18px;font-weight:650;line-height:1.45;overflow-wrap:anywhere}
.knowledge-detail-dialog .el-dialog__headerbtn{top:5px;right:8px;width:40px;height:40px}
.knowledge-detail-dialog>.el-dialog__body{min-height:0;padding:14px 18px!important;overflow-y:auto;overscroll-behavior:contain}
.knowledge-detail-dialog>.el-dialog__footer{flex:none;padding:10px 18px!important;border-top:1px solid #edf0f3}
.knowledge-detail-dialog .knowledge-detail{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;overflow-wrap:anywhere}
.knowledge-detail-dialog .knowledge-detail section h3{font-size:14px;margin:0 0 4px}
.knowledge-detail-dialog .detail-file{display:grid;grid-template-columns:22px minmax(0,1fr);gap:8px 10px;align-items:start;padding:12px;border:1px solid #e2e8ed;border-radius:10px;background:#f7f9fb}
.knowledge-detail-dialog .detail-file>.el-icon{font-size:21px;color:#617b8d;margin-top:2px}
.knowledge-detail-dialog .detail-file-info strong{display:block;font-size:14px;font-weight:600;line-height:1.5}
.knowledge-detail-dialog .detail-file-info small{display:block;margin-top:3px;color:#67798a;font-size:12px}
.knowledge-detail-dialog .detail-file-actions{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.knowledge-detail-dialog .detail-file-actions .el-button{min-width:0;min-height:44px;padding-inline:8px;margin:0}
.knowledge-detail-dialog :is(.detail-document-summary,.detail-document-text){min-width:0;overflow-x:auto}
.knowledge-detail-dialog .fault-information{font-size:13px;color:#526a7c}
.knowledge-detail-dialog .fault-information>summary{width:fit-content;padding:5px 0;cursor:pointer}
.knowledge-detail-dialog .fault-information dl{display:grid;gap:6px;margin:8px 0 0}
.knowledge-detail-dialog .fault-information dl>div{display:grid;grid-template-columns:68px minmax(0,1fr);gap:8px}
.knowledge-detail-dialog .fault-information dt{color:#697987}
.knowledge-detail-dialog .fault-information dd{margin:0}
.knowledge-detail-dialog .knowledge-detail-actions{display:flex;align-items:center;gap:8px;width:100%}
.knowledge-detail-dialog .knowledge-fault-actions{flex-wrap:wrap}
.knowledge-detail-dialog .knowledge-fault-actions .el-button{margin:0}
.knowledge-detail-dialog .knowledge-detail-actions>span{flex:1}
.knowledge-detail-dialog .knowledge-detail-actions>.el-button{margin:0;min-height:38px}

.knowledge-file-reader.el-dialog{margin:3dvh auto!important;max-height:94dvh;display:flex;flex-direction:column;overflow:hidden}
.knowledge-file-reader.el-dialog.is-pdf-preview{height:min(94vh,1050px)!important;height:min(94dvh,1050px)!important;padding:0!important}
.knowledge-file-reader.el-dialog.is-pdf-preview>.el-dialog__header{flex:none;margin:0;padding:12px 52px 12px 16px!important}
.knowledge-file-reader.is-pdf-preview .el-dialog__title{display:block;font-size:16px;line-height:1.4;overflow-wrap:anywhere}
.knowledge-file-reader.is-pdf-preview .el-dialog__headerbtn{top:3px;right:7px;width:40px;height:40px}
.knowledge-file-reader.el-dialog>.el-dialog__body{flex:1;min-height:0;max-height:none!important;display:flex;flex-direction:column;overflow:hidden!important}
.knowledge-file-reader.el-dialog.is-pdf-preview>.el-dialog__body{padding:0!important}
.knowledge-file-reader.is-pdf-preview .el-alert{flex:none}
.knowledge-file-reader.is-pdf-preview .file-preview.is-pdf{flex:1 1 0;min-height:0;min-width:0;display:flex;overflow:hidden;background:#edf1f5}
.knowledge-file-reader.is-pdf-preview .pdf-reader{flex:1 1 0;height:auto;min-height:0;border-radius:0}
.knowledge-file-reader.el-dialog.is-pdf-preview>.el-dialog__footer{flex:none;padding:8px 12px!important}
.knowledge-file-reader.el-dialog.is-reader-fullscreen{position:fixed;inset:0;width:100%!important;max-width:none!important;height:100vh!important;height:100dvh!important;max-height:none!important;margin:0!important;border-radius:0!important}
.knowledge-file-reader.el-dialog.is-reader-fullscreen>.el-dialog__footer{display:none}
.knowledge-file-reader .preview-status{padding:12px 16px;margin:0;color:#586d80}
.knowledge-file-reader.el-dialog.is-reader-fullscreen>.el-dialog__header{display:none}
/* Follow the real viewport in both orientations; never rotate the reading controls. */
.knowledge-file-reader.is-reader-fullscreen .pdf-toolbar{padding-top:max(6px,env(safe-area-inset-top));padding-left:max(8px,env(safe-area-inset-left));padding-right:max(8px,env(safe-area-inset-right))}
.knowledge-file-reader.is-reader-fullscreen .pdf-surface{padding-bottom:max(8px,env(safe-area-inset-bottom))}

</style>
<style src="../components/knowledge/knowledge-assistant.css"></style>
