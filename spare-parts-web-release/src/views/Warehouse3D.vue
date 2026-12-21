<template>
  <div class="warehouse-page">
    <section class="control-panel panel" :class="{ 'mobile-filters-open': mobileFiltersOpen }">
      <div class="locator-field">
        <label>快速定位备件</label>
        <el-select
          v-model="selectedPartId"
          filterable
          remote
          clearable
          reserve-keyword
          popper-class="warehouse-part-options"
          :remote-method="searchParts"
          :loading="partSearching"
          :no-data-text="quRoom ? '没有匹配的备件' : '本库房没有匹配的固定货位'"
          :placeholder="quRoom ? '输入物料编码、名称或规格' : '输入物料编码、名称、规格或六位库位码'"
          style="width:100%"
          @change="choosePart"
          @clear="clearPart"
        >
          <el-option v-for="part in partOptions" :key="part._id" :value="part._id" :label="part.materialDesc || part.materialCode">
            <div class="part-option" :title="`${part.materialDesc || part.materialCode} · ${compactLocation(part)}`">
              <span><strong>{{ part.materialDesc || '未命名备件' }}</strong><small>{{ [part.materialCode, part.spec].filter(Boolean).join(' · ') }}</small></span>
              <em>{{ compactLocation(part) }}</em>
            </div>
          </el-option>
        </el-select>
      </div>
      <button type="button" class="mobile-filter-toggle" :aria-expanded="mobileFiltersOpen" aria-controls="warehouse-workshop-filter warehouse-area-filter" @click="mobileFiltersOpen=!mobileFiltersOpen">{{ workshopOptions.find(item=>item.code===workshopCode)?.name || '所属车间' }} · {{ groupFilters.find(item=>item.key===activeGroup)?.label || '全部区域' }}<span>{{ mobileFiltersOpen ? '收起筛选' : '筛选' }}</span></button>
      <div id="warehouse-workshop-filter" class="workshop-field">
        <label>所属车间</label>
        <el-select v-model="workshopCode" v-if="canSwitchStockWorkshop" style="width:100%" @change="changeWorkshop">
          <el-option v-for="item in workshopOptions" :key="item.code" :label="item.name" :value="item.code" />
        </el-select>
        <strong v-else>{{ workshopOptions.find(item => item.code === workshopCode)?.name }}</strong>
      </div>
      <div v-show="!quRoom" id="warehouse-area-filter" class="group-filter">
        <label>区域筛选</label>
        <div class="filter-chips">
          <button type="button" :class="{ active: activeGroup === '' }" @click="setGroup('')">全部</button>
          <button
            v-for="item in groupFilters"
            :key="item.key"
            type="button"
            class="has-color"
            :class="{ active: activeGroup === item.key }"
            :style="{ '--filter-color': item.color }"
            @click="setGroup(item.key)"
          ><i aria-hidden="true"></i>{{ item.label }}</button>
        </div>
      </div>
    </section>

    <QuWarehouseRoom v-if="quRoom" />
    <section v-show="!quRoom" ref="fullscreenArea" class="warehouse-workspace" :class="{ 'is-panel-collapsed': sidePanelCollapsed }">
      <article class="model-card panel">
        <div class="model-toolbar">
          <div class="model-title">
            <div class="model-title-heading"><strong>{{ layout?.room?.name || '原粮车间备件库' }}</strong>
              <el-tooltip v-if="!appSurface && embeddedMini" content="刷新布局" placement="top">
                <el-button class="refresh-layout-button" :loading="loading" aria-label="刷新布局" @click="loadLayout"><el-icon v-if="!loading"><Refresh /></el-icon><span>刷新</span></el-button>
              </el-tooltip></div>
            <template v-if="displayMode==='3d'"><span class="desktop-scene-help">{{ viewMode==='top'?'拖动平移 · Ctrl+滚轮缩放 · 双击回立体':'左键拖动旋转 · Ctrl+滚轮缩放 · 右键拖动平移 · 双击复位' }}</span><span class="touch-scene-help">{{ viewMode==='top'?'单指平移 · 双指缩放、平移 · 点击货架查看':'单指旋转 · 双指缩放、平移 · 点击货架查看' }}</span></template>
            <span v-else>平面图适合快速确认货架相对位置与入口方向</span>
          </div>
          <div v-if="isFullscreen" class="fullscreen-locator">
            <el-select
              v-model="selectedPartId"
              filterable
              remote
              clearable
              reserve-keyword
              :remote-method="searchParts"
              :loading="partSearching"
              no-data-text="本库房没有匹配的固定货位"
              placeholder="全屏搜索备件或库位码"
              @change="choosePart"
              @clear="clearPart"
            >
              <el-option v-for="part in partOptions" :key="`full-${part._id}`" :value="part._id" :label="`${part.materialCode} · ${part.materialDesc || '未命名备件'}`" />
            </el-select>
          </div>
          <div class="model-actions">
            <div class="view-mode-tools">
              <el-button-group aria-label="库房展示方式">
                <el-button aria-label="3D立体" :type="displayMode === '3d' ? 'primary' : ''" :aria-pressed="displayMode === '3d'" @click="displayMode='3d'"><span class="mode-full-label">3D立体</span><span class="mode-short-label" aria-hidden="true">3D</span></el-button>
                <el-button aria-label="2D平面" :type="displayMode === '2d' ? 'primary' : ''" :aria-pressed="displayMode === '2d'" @click="displayMode='2d'"><span class="mode-full-label">2D平面</span><span class="mode-short-label" aria-hidden="true">2D</span></el-button>
              </el-button-group>

            </div>
            <el-dropdown v-if="displayMode==='3d'" class="desktop-scene-control" trigger="click" @command="setPartModelMode">
              <el-button><el-icon><Box /></el-icon>{{ partModelModeLabel }}<el-icon class="el-icon--right"><ArrowDown /></el-icon></el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item v-for="item in partModelMenuItems" :key="item.command" :command="item.command" :divided="item.divided" :disabled="item.disabled">{{ item.label }}</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <el-dropdown v-if="displayMode==='3d'" class="scene-view-menu desktop-scene-control" trigger="click" @command="setView"><el-button><el-icon><View /></el-icon>视角：{{viewMode==='perspective'?'立体':'俯视'}}<el-icon class="el-icon--right"><ArrowDown /></el-icon></el-button><template #dropdown><el-dropdown-menu><el-dropdown-item :command="viewMenuAction.command">{{ viewMenuAction.label }}</el-dropdown-item></el-dropdown-menu></template></el-dropdown>
            <el-button v-if="displayMode==='3d'" class="touch-reset-button desktop-scene-control" @click="resetPerspectiveView">复位视角</el-button>
            <el-button class="panel-toggle-button desktop-scene-control" :aria-pressed="!sidePanelCollapsed" :title="sidePanelCollapsed ? '显示货架' : '收起货架'" @click="toggleSidePanel">
              <el-icon><ArrowLeftBold v-if="sidePanelCollapsed" /><ArrowRightBold v-else /></el-icon>货架
            </el-button>
            <el-button class="fullscreen-button" :type="isFullscreen ? 'primary' : ''" @click="toggleFullscreen">
              <el-icon><FullScreen /></el-icon>{{ isFullscreen ? '退出全屏' : '全屏' }}
            </el-button>
            <el-dropdown class="mobile-scene-menu" trigger="click" @command="mobileSceneCommand">
              <el-button aria-label="更多库位操作">更多<el-icon><ArrowDown /></el-icon></el-button>
              <template #dropdown><el-dropdown-menu>
                <el-dropdown-item command="shelves">{{ sidePanelCollapsed ? '显示货架列表' : '收起货架列表' }}</el-dropdown-item>
                <template v-if="displayMode==='3d'">
                  <el-dropdown-item command="reset">复位视角</el-dropdown-item>
                  <el-dropdown-item :command="viewMenuAction.command">{{ viewMenuAction.label }}</el-dropdown-item>
                  <el-dropdown-item v-for="(item,index) in partModelMenuItems" :key="item.command" :command="'models:'+item.command" :divided="index===0 || item.divided" :disabled="item.disabled">{{ item.label }}</el-dropdown-item>
                </template>
              </el-dropdown-menu></template>
            </el-dropdown>
          </div>
        </div>
        <div v-show="displayMode==='3d'" ref="stage" class="three-stage" data-app-pull-ignore :class="{ 'is-loading': !sceneReady && (loading || partsLoading || modelsPreparing) }">
          <div v-if="!sceneReady && (loading || partsLoading || modelsPreparing) && !loadError" class="stage-loading" role="status" aria-live="polite"><el-icon class="is-loading"><Loading /></el-icon><span>{{sceneLoadingText}}</span><small v-if="loadProgress.phase==='models' && loadProgress.total">{{loadProgress.done}} / {{loadProgress.total}} 个库位已准备<template v-if="loadProgress.failed"> · {{loadProgress.failed}} 个模型加载失败，保留占位标记</template></small></div>
          <div v-if="(refreshing && !quietRefresh) || refreshError" class="refresh-status" role="status">{{ refreshError || '正在核对最新库位与库存…' }}<el-button v-if="refreshError" text @click="refreshCachedWarehouse()">重试</el-button></div>
          <div v-if="loadError && !webglError" class="stage-error" role="alert"><el-icon><Warning /></el-icon><strong>库位加载未完成</strong><span>{{loadError}}</span><el-button @click="loadLayout">重新加载</el-button></div>
          <div v-if="!loading && !partsLoading && !modelsPreparing && loadProgress.failed && !loadError" class="model-load-warning" role="status">{{loadProgress.failed}} 个模型加载失败，已保留库存占位标记 <el-button text @click="loadPartModels">重试模型</el-button></div>
          <div v-if="webglError" class="stage-error">
            <el-icon><Warning /></el-icon>
            <strong>当前浏览器未启用 3D 图形</strong>
            <span>可切换“2D平面”或使用货架列表查看库位；也可更新微信或浏览器后重试。</span>
          </div>
          <div v-if="partsLoading||modelsPreparing" class="model-stream-status" role="status">{{ partsLoading?'正在读取库存…':'正在展示模型 '+loadProgress.done+' / '+(loadProgress.total||0) }}</div><details class="stock-model-legend" :open="!nativeAndroid" aria-label="备件模型颜色说明"><summary>图例</summary><span><i class="normal"></i>库存正常</span><span><i class="low"></i>零库存 / 需要补充</span><span><i class="unconfigured"></i>订购点未配置</span><span>◇ 模型占位</span></details>
        </div>
        <div v-show="displayMode==='2d'" class="two-stage">
          <div v-if="!appSurface && !embeddedMini && loadError" class="stage-error" role="alert"><el-icon><Warning /></el-icon><strong>库位加载未完成</strong><span>{{loadError}}</span><el-button @click="loadLayout">重新加载</el-button></div>
          <div v-else-if="!appSurface && !embeddedMini && refreshError" class="refresh-status" role="status">{{ refreshError }}<el-button text @click="refreshCachedWarehouse()">重试</el-button></div>
          <div class="floor-label">现场平面图</div><div class="east-label">{{ eastDirectionLabel }}</div><div class="entrance-2d" :style="entrancePlanStyle"><el-icon><Right /></el-icon>入口</div>
          <button v-for="shelf in visibleShelves" :key="`plan-${shelf.id}`" type="button" class="plan-shelf" :class="{active:selectedShelf?.id===shelf.id,unnamed:shelf.shelfNo==null}" :style="planStyle(shelf)" @click="selectShelf(shelf,false)"><strong>{{ shelf.displayName }}</strong><small>{{ shelf.partsCount }} 条</small></button>
          <div v-for="sp in stagingPoints" :key="`sp-${sp.id}`" class="plan-staging" :style="stagingStyle(sp)" :title="sp.description || sp.name"><span>{{ sp.name }}</span></div>
        </div>
        <p v-if="displayMode==='2d'" class="plan-help">按真实相对位置显示；点击货架查看层数与备件。暂存点为历史只读标记。</p>
      </article>

      <aside v-show="!sidePanelCollapsed" class="shelf-panel panel" :class="{'is-stock-detail':stockDetailVisible}">
        <section v-if="stockDetailVisible" class="stock-detail-panel" v-loading="stockDetailLoading">
          <header><strong>备件详情</strong><el-button text aria-label="关闭备件详情" @click="stockDetailVisible=false"><el-icon><Close /></el-icon></el-button></header>
          <h3>{{ selectedPart?.materialDesc }}</h3><div class="stock-identity-line"><code>{{ selectedPart?.materialCode }}</code><el-tag :type="stockHealth(selectedPart).type">{{ stockHealth(selectedPart).label }}</el-tag></div>
          <PartModelDetail :part="selectedPart" compact hide-document-link />
          <dl class="stock-detail-fields"><div v-if="selectedPart?.spec"><dt>规格型号</dt><dd>{{ selectedPart.spec }}</dd></div><div><dt>库位</dt><dd>{{ compactLocation(selectedPart) }}</dd></div><div><dt>当前库存</dt><dd>{{ selectedPart?.totalStock }} {{ selectedPart?.unit }}</dd></div><div><dt>订购点 / 最高储备</dt><dd>{{ selectedPart?.reorderPoint ?? '未配置' }} / {{ selectedPart?.maxStock ?? '未配置' }}</dd></div><div><dt>不含税单价</dt><dd>{{ selectedPart?.price == null ? '未配置' : `¥ ${Number(selectedPart.price).toFixed(2)}` }}</dd></div></dl>
          <div v-if="stockDetailError" role="alert">详情加载失败 <el-button link @click="loadStockDetail(selectedPart)">重新加载</el-button></div>
          <div v-if="stockDetailCandidates.length>1" class="stock-slot-choices"><strong>同一货位的备件</strong><button v-for="part in stockDetailCandidates" :key="part._id" :class="{active:String(part._id)===String(selectedPart?._id)}" @click="locatePart(part)">{{ part.materialCode }} · {{ part.materialDesc }}</button></div>
          <div class="stock-detail-actions">
            <router-link v-if="stockDocumentsRoute" :to="stockDocumentsRoute" custom v-slot="{ href, navigate }">
              <el-button tag="a" :href="href" @click="navigate"><el-icon aria-hidden="true"><Document /></el-icon>备件资料</el-button>
            </router-link>
            <el-button type="primary" @click="router.push({path:'/inventory',query:{...inventoryRouteQuery({workshopCode:selectedPart?.workshopCode}),inventoryId:selectedPart?._id}})">查看完整台账</el-button>
          </div>
        </section>
        <template v-else>
        <header>
          <div><span>{{ panelMode === 'parts' ? '本架备件' : '货架导航' }}</span><strong>{{ panelMode === 'parts' ? shelfPartsCountText : `${visibleShelves.length} 组` }}</strong></div>
          <div class="panel-head-actions">
            <el-button v-write="canEditCurrentWorkshop" v-if="displayMode === '3d' && selectedShelf && $showControl(canEditCurrentWorkshop)" link type="primary" @click="openShelfEditor(selectedShelf)">
              <el-icon><EditPen /></el-icon>标牌设置
            </el-button>
          </div>
        </header>

        <div v-if="selectedShelf" class="panel-tabs" role="tablist" aria-label="货架信息视图">
          <button type="button" :class="{ active: panelMode === 'shelves' }" @click="panelMode = 'shelves'">货架导航</button>
          <button type="button" :class="{ active: panelMode === 'parts' }" @click="panelMode = 'parts'">本架备件 <b>{{ shelfPartsLoading ? '…' : displayedShelfParts.length }}</b></button>
        </div>

        <div v-if="selectedPart && panelMode === 'parts'" class="located-part">
          <div class="located-icon"><el-icon><LocationFilled /></el-icon></div>
          <div class="located-identity">
            <strong :title="selectedPartDisplay.name">{{ selectedPartDisplay.name }}</strong>
            <div class="located-code"><span>物料编码</span><code>{{ selectedPartDisplay.code }}</code></div>
          </div>
          <p v-if="selectedPartDisplay.spec" class="located-spec"><span>规格</span>{{ selectedPartDisplay.spec }}</p>
          <dl class="located-location">
            <div><dt>货架</dt><dd>{{ displayPositionNumber(selectedPartLocation.shelf) }}</dd></div>
            <div><dt>侧别</dt><dd>{{ sideText(selectedPartLocation.position) }}</dd></div>
            <div><dt>层数</dt><dd>{{ selectedLocationSegments.layer }}</dd></div>
            <div><dt>货位</dt><dd>{{ displayPositionNumber(selectedPartLocation.location) }}</dd></div>
          </dl>
          <button class="located-qr" type="button" @click="openQr"><el-icon><Link /></el-icon>定位二维码</button>
        </div>

        <div v-if="selectedShelf && panelMode === 'parts'" class="layer-map">
          <div class="layer-map-title">
            <div><strong>货架层位图</strong><small>已选 {{ selectedLayers.length }}/{{ commonShelfLevels }} 层</small></div>
            <button type="button" :class="{ active: allLayersSelected }" @click="selectAllLayers">全选</button>
          </div>
          <button v-for="item in layerStats" :key="item.layer" type="button" :class="{active:selectedLayers.includes(item.layer),located:Number(selectedPartLocation.layer)===item.layer}" @click="toggleLayer(item.layer)">
            <span><b>{{ item.layer }}层</b><small>{{ item.layer === bottomLayer ? '最下层' : item.layer === topLayer ? '最上层' : '' }}</small></span><i></i><strong>{{ item.count }} 条</strong>
          </button>
        </div>

        <div v-if="selectedShelf && panelMode === 'shelves'" class="selected-shelf-card">
          <div class="shelf-card-top">
            <div><span>当前货架</span><strong>{{ selectedShelf.displayName }}</strong></div>
            <span v-if="selectedShelf.isVendor" class="shelf-kind-badge is-vendor">厂家备件</span>
            <span v-else-if="selectedShelf.shelfNo == null" class="shelf-kind-badge is-unnamed">待编号</span>
          </div>
          <dl>
            <div><dt>所属区域</dt><dd>{{ selectedShelf.workshopGroup }}</dd></div>
            <div><dt>货架层数</dt><dd>{{ commonShelfLevels }} 层</dd></div>
            <div><dt>备件条目</dt><dd>{{ selectedShelf.partsCount }} 条</dd></div>
            <div><dt>低库存</dt><dd :class="{ danger: selectedShelf.lowStockCount }">{{ selectedShelf.lowStockCount }} 条</dd></div>
          </dl>
        </div>

        <div v-show="panelMode === 'shelves'" class="shelf-list">
          <button
            v-for="shelf in visibleShelves"
            :key="shelf.id"
            type="button"
            :class="{ active: selectedShelf?.id === shelf.id, unnamed: shelf.shelfNo == null }"
            @click="selectShelf(shelf, true)"
          >
            <span class="shelf-number">{{ displayPositionNumber(shelf.shelfNo) }}</span>
            <span class="shelf-copy"><strong>{{ shelf.displayName }}</strong><small>{{ shelf.workshopGroup }} · {{ shelf.partsCount }} 条备件</small></span>
            <el-icon><ArrowRight /></el-icon>
          </button>
        </div>

        <div v-if="selectedShelf && panelMode === 'parts'" class="shelf-parts is-expanded">
          <div class="parts-heading"><strong>货架内备件</strong><span>{{ displayedShelfParts.length }} 条</span></div>
          <div v-loading="shelfPartsLoading" class="parts-scroll">
            <button v-for="part in displayedShelfParts" :key="part._id" type="button" :class="{ active: selectedPart?._id === part._id }" @click="locatePart(part)">
              <span><strong>{{ part.materialDesc || part.materialCode }}</strong><small>{{ part.materialCode }} · {{ compactLocation(part) }}</small></span>
              <em>{{ part.totalStock }} {{ part.unit || '个' }}</em>
            </button>
            <p v-if="shelfPartsError" role="alert">{{shelfPartsError}} <button @click="selectShelf(selectedShelf,false,false,false)">重试</button></p>
            <el-empty v-if="!shelfPartsLoading && !shelfPartsError && !displayedShelfParts.length" :image-size="58" description="当前层暂无备件记录" />
          </div>
        </div>
        </template>
      </aside>
    </section>

    <section v-if="!quRoom" class="code-guide panel">
      <div class="code-display">
        <span class="guide-title">六位库位码 <el-tooltip content="编码依次为：两位货架号、东/西侧、一位层数、两位南北货位。点击备件后会自动更新。" placement="top"><el-icon><QuestionFilled /></el-icon></el-tooltip></span>
        <strong><i>{{ selectedLocationSegments.shelf }}</i><i>{{ selectedLocationSegments.position }}</i><i>{{ selectedLocationSegments.layer }}</i><i>{{ selectedLocationSegments.slot }}</i></strong>
      </div>
      <ol>
        <li><b>01–99</b><span>货架号</span></li>
        <li><b>1 / 2</b><span>东侧 / 西侧</span></li>
        <li><b>1–4</b><span>{{ topLayer === 1 ? '从上至下的层数' : '从下至上的层数' }}</span></li>
        <li><b>01–99</b><span>从南至北的货位</span></li>
      </ol>
    </section>

    <el-dialog v-model="editorVisible" title="货架标牌设置" width="min(560px, 94vw)" destroy-on-close>
      <div v-if="editingShelf" class="editor-preview">
        <span class="preview-number">{{ editShelfNoText || '—' }}</span>
        <div><strong>{{ editForm.displayName || (editShelfNoText ? `${editShelfNoText}货架` : '未命名货架') }}</strong><small>{{ editingShelf.workshopGroup }} · {{ editingShelf.partsCount || 0 }} 条备件 · 固定 4 层</small></div>
        <span class="editor-status">布局固定</span>
      </div>
      <el-form label-position="top" class="shelf-editor-form">
        <section class="editor-section">
          <header><strong>标牌信息</strong><span>仅维护名称与编号，不改变位置、尺寸或工段颜色</span></header>
          <div class="editor-basic-grid">
            <el-form-item label="货架名称">
              <el-input v-model="editForm.displayName" maxlength="60" show-word-limit clearable placeholder="例如：减速机专用架" />
            </el-form-item>
            <el-form-item label="货架号（1–99）">
              <el-input v-model="editForm.shelfNo" maxlength="2" clearable placeholder="留空表示暂未编号" @input="sanitizeShelfNo" />
            </el-form-item>
          </div>
          <el-alert v-if="editorRenumbering" title="正在修改已使用货架的编号" description="保存后会同步更新本架全部备件的六位库位码，并写入审计记录。" type="warning" :closable="false" show-icon />
        </section>
      </el-form>
      <template #footer>
        <el-button @click="editorVisible = false">取消</el-button>
        <el-button v-write type="primary" :loading="editorSubmitting" @click="submitShelfEdit">保存标牌</el-button>
      </template>
    </el-dialog>
    <el-dialog v-model="qrVisible" title="备件定位二维码" width="min(430px, 92vw)">
      <div class="qr-card"><img v-if="qrDataUrl" :src="qrDataUrl" alt="备件定位二维码" /><div><strong>{{ selectedPart?.materialDesc || selectedPart?.materialCode }}</strong><span>{{ compactLocation(selectedPart) }}</span><small>手机扫码后登录网页即可直接定位到此备件</small></div></div>
      <template #footer><el-button @click="copyLocationLink"><el-icon><CopyDocument /></el-icon>复制定位链接</el-button><el-button type="primary" @click="downloadQr"><el-icon><Download /></el-icon>下载二维码</el-button></template>
    </el-dialog>
  </div>
</template>

<style scoped>
.warehouse-page .plan-shelf.active{color:#583a00;background:#ffd65a;border-color:#bf8600;outline:4px solid #f7bd3c88;filter:none}.warehouse-page .shelf-list button.active{color:#694500;background:#fff2bc;box-shadow:inset 3px 0 #e9a700}.warehouse-page .selected-shelf-card{border-color:#e8c161;background:#fffae7}
.stage-loading small{font-size:12px;color:#667085}.model-load-warning{position:absolute;top:12px;left:12px;right:12px;z-index:4;display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 12px;border:1px solid #f1d298;background:#fff8e8;border-radius:8px;font-size:12px;color:#795919}
</style>
<script setup>
const nativeAndroid=typeof navigator!=='undefined'&&navigator.userAgent.includes('DigitalWorkbenchAndroid/')
import { isAppSurface } from '../app/surface.mjs'
import { useAppPullRefresh } from '../app/pull-refresh.mjs'
const appSurface=isAppSurface()

import { computed, defineAsyncComponent, nextTick, onActivated, onDeactivated, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { collectParts } from '../utils/collect-parts.mjs'
import { createShelfPartsCache } from '../utils/shelf-parts-cache.mjs'
import { streamModelJobs } from '../utils/progressive-models.mjs'
import { stockHealth } from '../utils/stock-health.mjs'
import { useRoute, useRouter } from 'vue-router'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { CSS2DObject, CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js'
import { bindStockLocator } from '../utils/warehouse-locator.mjs'
import { flattenStockModel, instanceStockModels, stockPartsForHit } from '../utils/stock-model-geometry.mjs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import QRCode from 'qrcode'
import PartModelDetail from '../components/PartModelDetail.vue'
import { partDocumentsRoute } from '../utils/spare-documents.mjs'
import { canReadAllStockWorkshops, defaultInventoryWorkshop, inventoryRouteQuery, stockReadScope } from '../utils/inventory-scope.mjs'
import { usesTextPartLocation } from '../utils/inventory-presentation.mjs'
import { getPart, getParts, getWarehouseLayout, updateWarehouseShelf, getStagingPoints } from '../api'
import { canEditWorkshop, getUser } from '../auth'
import { overviewModelRotation, modelFitScale, slotModelBounds } from '../utils/model-fit.mjs'
import { warehouseModelUrl } from '../utils/evidence-models.mjs'
import {
  COMMON_SHELF_LEVELS,
  VENDOR_SIGN_COLOR,
  applyPhysicalShelfLayout,
  layerLocalY,
  partBelongsToShelf,
  hasFixedShelfLocation,
  resolvePartLocation,
  sideAwareSlotLocalX,
  sideLocalZ,
  slotCapacityForLocation
} from '../utils/warehouse-location.mjs'
import { DEFAULT_WAREHOUSE_ROOM, planDepth, planEastLabel, planEntrance, planPosition, planWidth } from '../utils/warehouse-plan.mjs'
import { locatedPartDisplay } from '../utils/located-part-display.mjs'
import { useVisiblePageRefresh } from '../utils/visible-page-refresh.mjs'

const stage = ref(null)
const route = useRoute()
const embeddedMini = computed(() => route.query.mini === '1')
const router = useRouter()
const fullscreenArea = ref(null)
const loading = ref(true)
const modelsPreparing = ref(false)
const partsLoading=ref(false),loadError=ref(''),loadProgress=ref({phase:'layout',loaded:0,total:null,done:0,failed:0})
const sceneReady=ref(false),refreshing=ref(false),quietRefresh=ref(false),refreshError=ref('')
let sceneActive=true,firstActivation=true,resumeToken=0,handledRoutePartId=''
const sceneLoadingText=computed(()=>loadProgress.value.phase==='layout'?'正在读取库位布局':loadProgress.value.phase==='staging'?'正在读取暂存点':loadProgress.value.phase==='parts'?`正在读取备件 ${loadProgress.value.loaded}${loadProgress.value.total===null?'': ' / '+loadProgress.value.total} 条`:loadProgress.value.phase==='models'?'正在准备备件模型':'正在呈现场景')
const layout = ref(null)
const shelves = ref([])
const stockUser = getUser()
const canSwitchStockWorkshop = canReadAllStockWorkshops(stockUser)
const QuWarehouseRoom = defineAsyncComponent(() => import('../components/QuWarehouseRoom.vue'))
const defaultWorkshop = !embeddedMini.value && defaultInventoryWorkshop(stockUser) === 'qu_making' ? 'qu_making' : 'raw_grain'
const workshopCode = ref(stockReadScope(stockUser, { workshopCode: String(route.query.workshopCode || defaultWorkshop) }).workshopCode)
const quRoom = computed(() => !embeddedMini.value && usesTextPartLocation(workshopCode.value))
const workshopOptions = ref([
  { code: 'raw_grain', name: '原粮车间' },
  ...(!embeddedMini.value ? [{ code: 'qu_making', name: '制曲车间' }] : []),
  { code: 'brewing', name: '酿酒车间' }
])
const activeGroup = ref('')
const mobileFiltersOpen = ref(false)
function mobileSceneCommand(command) {
  if (command === 'shelves') toggleSidePanel()
  else if (command === 'reset') return resetPerspectiveView()
  else if (command === 'perspective' || command === 'top') return setView(command)
  else if (command.startsWith('models:')) return setPartModelMode(command.slice(7))
}
const selectedShelf = ref(null)
const stockDetailVisible = ref(false), stockDetailLoading = ref(false), stockDetailError = ref(false), stockDetailCandidates = ref([])
let stockDetailToken = 0
async function loadStockDetail(part) {
  const token=++stockDetailToken
  if (!part?._id) { stockDetailLoading.value=false; return }
  stockDetailLoading.value=true;stockDetailError.value=false
  try { const result=await getPart(part._id);if(token===stockDetailToken)selectedPart.value=result.data } catch { if(token===stockDetailToken)stockDetailError.value=true } finally { if(token===stockDetailToken)stockDetailLoading.value=false }
}
const selectedPart = ref(null)
const stockDocumentsRoute = computed(() => partDocumentsRoute(selectedPart.value, stockUser))
const selectedPartId = ref('')
const partOptions = ref([])
const partSearching = ref(false)
const shelfParts = ref([])
const shelfPartsLoading = ref(false)
const shelfPartsError = ref('')
const shelfPartsCache=createShelfPartsCache()
const panelMode = ref('shelves')
const sidePanelCollapsed = ref(true)
const viewMode = ref('perspective')
const viewMenuAction = computed(() => viewMode.value==='top' ? {command:'perspective',label:'立体视角'} : {command:'top',label:'俯视视角'})
const displayMode = ref('3d')
const selectedLayers = ref(Array.from({ length: COMMON_SHELF_LEVELS }, (_, index) => index + 1))
const isFullscreen = ref(false)
const webglError = ref(false)
const editorVisible = ref(false)
const editingShelf = ref(null)
const editorSubmitting = ref(false)
const editForm = reactive({ displayName: '', shelfNo: '' })
const qrVisible = ref(false)
const qrDataUrl = ref('')
// A phone enters to find a location. Load the stock models only when requested.
const partModelMode = ref(nativeAndroid ? 'hidden' : 'all')
const lastVisiblePartModelMode = ref('all')
const allLocatedParts = ref([])
const canEditCurrentWorkshop = computed(() => !nativeAndroid && canEditWorkshop(workshopCode.value))
const stagingPoints = ref([])
const VENDOR_FILTER = '__VENDOR__'

const workshopGroups = computed(() => [...new Set(shelves.value.map(item => item.workshopGroup).filter(Boolean))])
const groupFilters = computed(() => {
  const items = workshopGroups.value.map(label => ({ key: label, label, color: areaColor(label) }))
  if (shelves.value.some(item => item.isVendor)) items.push({ key: VENDOR_FILTER, label: '厂家备件', color: VENDOR_SIGN_COLOR })
  return items
})
const visibleShelves = computed(() => shelves.value.filter(item => shelfMatchesFilter(item, activeGroup.value)))
const commonShelfLevels = computed(() => COMMON_SHELF_LEVELS)
const selectedPartLocation = computed(() => resolvePartLocation(selectedPart.value || {}))
const selectedPartDisplay = computed(() => locatedPartDisplay(selectedPart.value || {}))
const allLayersSelected = computed(() => selectedLayers.value.length === COMMON_SHELF_LEVELS)
const displayedShelfParts = computed(() => shelfParts.value.filter(part => selectedLayers.value.includes(Number(resolvePartLocation(part).layer))))
const shelfPartsCountText = computed(() => shelfPartsLoading.value ? '加载中…' : `${displayedShelfParts.value.length} 条`)
const topLayer = computed(() => workshopCode.value === 'raw_grain' ? 1 : COMMON_SHELF_LEVELS)
const bottomLayer = computed(() => workshopCode.value === 'raw_grain' ? COMMON_SHELF_LEVELS : 1)
const layerStats = computed(() => Array.from({ length: COMMON_SHELF_LEVELS }, (_, index) => ({ layer: index + 1, count: shelfParts.value.filter(part => Number(resolvePartLocation(part).layer) === index + 1).length })))
const editShelfNoText = computed(() => editForm.shelfNo ? `${displayPositionNumber(editForm.shelfNo)}号` : '')
const editorRenumbering = computed(() => editingShelf.value && String(editForm.shelfNo || '') !== String(editingShelf.value.shelfNo || ''))
const partModelModeLabel = computed(() => ({ hidden: '模型已隐藏', all: '模型：全部库存', normal: '模型：正常库存', low: '模型：低库存' }[partModelMode.value] || '模型：全部库存'))
const partModelMenuItems = computed(() => [
  { command: partModelMode.value==='hidden'?'show':'hidden', label: partModelMode.value==='hidden'?'展示模型':'隐藏模型', divided:false, disabled:false },
  { command:'all', label:'全部库存', divided:true, disabled:partModelMode.value==='all' },
  { command:'normal', label:'仅正常库存', divided:false, disabled:partModelMode.value==='normal' },
  { command:'low', label:'仅低库存', divided:false, disabled:partModelMode.value==='low' }
])
const selectedLocationSegments = computed(() => {
  const location = selectedPartLocation.value
  return {
    shelf: location.shelf == null ? '—' : padShelf(location.shelf),
    position: location.position || '—',
    layer: location.layer || '—',
    slot: location.location == null ? '—' : padSlot(location.location)
  }
})
const currentRoom = computed(() => layout.value?.room || DEFAULT_WAREHOUSE_ROOM)
const roomWidth = computed(() => planWidth(currentRoom.value, shelves.value, workshopCode.value))
const roomDepth = computed(() => planDepth(currentRoom.value))
const entrancePlanStyle = computed(() => {
  const { x, y, angle } = planEntrance(currentRoom.value, roomWidth.value, roomDepth.value)
  const arrow = { '--entrance-arrow': `${angle}deg` }
  if (angle === 0 || angle === 180) {
    const edge = angle === 0 ? { left: '-3px' } : { right: '-3px', left: 'auto' }
    return { ...arrow, ...edge, top: `${(0.5 + y / roomDepth.value) * 100}%`, transform: 'translateY(-50%)' }
  }
  const edge = angle === 90 ? { top: '-3px' } : { bottom: '-3px', top: 'auto' }
  return { ...arrow, ...edge, left: `${(0.5 + x / roomWidth.value) * 100}%`, transform: 'translateX(-50%)' }
})
const eastDirectionLabel = computed(() => planEastLabel(currentRoom.value))

let scene
let camera
let renderer
let labelRenderer
let controls
let raycaster
let pointer
let animationFrame
let resizeObserver
let shelfRoot
let markerRoot
let partModelsRoot
let roomRoot
let cameraAnimation
let pointerStart = null
const stagePointers = new Set()
let multiPointerGesture = false
let previousStageAspect = null
let partModelDrawToken = 0
let partModelsRequestToken = 0
let layoutRequestToken = 0
let partLocationRequestToken = 0
let partSearchRequestToken = 0
let shelfPartsRequestToken = 0
const gltfLoader = new GLTFLoader()
const customModelCache = new Map()
const stockMaterialCache = new Map()
const clickableMeshes = []

function overviewTarget() {
  return new THREE.Vector3(0, 1.2, 0)
}

function stageFramingScale(aspect = (stage.value?.clientWidth || 1) / (stage.value?.clientHeight || 1)) {
  const direction = new THREE.Vector3(-.75,.65,-1.09).normalize()
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),direction).normalize()
  const up = new THREE.Vector3().crossVectors(direction,right).normalize()
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera?.fov || 42) / 2)
  const tanH = tanV * Math.max(.25,aspect)
  let distance = 0
  // Fit each room corner to the viewport, including wall and shelf height.
  for (const x of [-roomWidth.value/2,roomWidth.value/2]) for (const y of [-1.2,4.8]) for (const z of [-roomDepth.value/2,roomDepth.value/2]) {
    const corner = new THREE.Vector3(x,y,z)
    distance = Math.max(distance, corner.dot(direction) + Math.max(Math.abs(corner.dot(right))/tanH,Math.abs(corner.dot(up))/tanV))
  }
  return distance * 1.1
}

function overviewCameraPosition(mode, target = overviewTarget()) {
  const aspect = (stage.value?.clientWidth || 1) / (stage.value?.clientHeight || 1)
  if (mode === 'top') {
    const tanV = Math.tan(THREE.MathUtils.degToRad(camera?.fov || 42)/2)
    return new THREE.Vector3(target.x, Math.max(roomDepth.value/(2*tanV),roomWidth.value/(2*tanV*Math.max(.25,aspect)))*1.1+6,target.z+.01)
  }
  return target.clone().add(new THREE.Vector3(-.75,.65,-1.09).normalize().multiplyScalar(stageFramingScale(aspect)))
}

function eastVector(direction = currentRoom.value.eastDirection) {
  return {
    '+x': new THREE.Vector3(1, 0, 0), '-x': new THREE.Vector3(-1, 0, 0),
    '+z': new THREE.Vector3(0, 0, 1), '-z': new THREE.Vector3(0, 0, -1)
  }[direction] || new THREE.Vector3(1, 0, 0)
}


function padShelf(value) { return String(value ?? '').padStart(2, '0') }
function padSlot(value) { return value == null || value === '' ? '—' : String(value).padStart(2, '0') }
function displayPositionNumber(value) { return String(value ?? '').replace(/^0+(?=\d)/, '') || '—' }
function shelfLabel(value) { return value == null || value === '' ? '未编号货架' : `${displayPositionNumber(value)}号货架` }
function sideText(value) { return String(value) === '1' ? '东侧' : String(value) === '2' ? '西侧' : '未标侧面' }
function areaColor(group) {
  const value = String(group || '')
  if (value.includes('蒸')) return '#b4232d'
  if (value.includes('破曲')) return '#d97706'
  if (value.includes('五粮')) return '#0f766e'
  if (value.includes('输送')) return '#6d4ab0'
  return '#64748b'
}
function compactLocation(part) {
  if (!part) return '库位待确认'
  if (!hasFixedShelfLocation(part)) return [part.warehouseAreaName, part.locationNote].filter(Boolean).join(' · ') || '库位待确认'
  const location = resolvePartLocation(part)
  if (location.locationCode) return location.locationCode
  return `${shelfLabel(location.shelf)} · ${sideText(location.position)} · ${location.layer || '-'}层 · ${displayPositionNumber(location.location)}位`
}

function selectAllLayers() {
  selectedLayers.value = Array.from({ length: COMMON_SHELF_LEVELS }, (_, index) => index + 1)
}

function toggleLayer(layer) {
  const value = Number(layer)
  if (allLayersSelected.value) {
    selectedLayers.value = [value]
    return
  }
  selectedLayers.value = selectedLayers.value.includes(value)
    ? selectedLayers.value.filter(item => item !== value)
    : [...selectedLayers.value, value].sort((a, b) => a - b)
}

function planStyle(shelf) {
  const { x, y, angle } = planPosition(shelf.position)
  const width = Math.max(Number(shelf.size?.width) || 2.8, 1.6)
  const depth = Math.max(Number(shelf.size?.depth) || 0.75, 0.6)
  return {
    left: `${((x + roomWidth.value / 2) / roomWidth.value) * 100}%`,
    top: `${((roomDepth.value / 2 + y) / roomDepth.value) * 100}%`,
    width: `${Math.max((width / roomWidth.value) * 100, 6)}%`,
    height: `${Math.max((depth / roomDepth.value) * 100, 2.8)}%`,
    transform: `translate(-50%,-50%) rotate(${angle}deg)`,
    '--plan-color': shelf.isVendor ? VENDOR_SIGN_COLOR : areaColor(shelf.workshopGroup)
  }
}

function shelfMatchesFilter(shelf, filter) {
  if (!filter) return true
  if (filter === VENDOR_FILTER) return Boolean(shelf?.isVendor)
  return shelf?.workshopGroup === filter
}

function openTextInventory(workshopCode, value) {
  const id = typeof value === 'string' || typeof value === 'number' ? String(value) : ''
  return router.replace({ path: '/inventory', query: inventoryRouteQuery({ workshopCode }, /^\d+$/.test(id) ? { inventoryId: id } : {}) })
}
async function loadLayout() {
  const requestedWorkshop = workshopCode.value
  if (usesTextPartLocation(requestedWorkshop)) {
    if (embeddedMini.value) return openTextInventory(requestedWorkshop, route.query.partId)
    layoutRequestToken++
    cancelAnimationFrame(animationFrame)
    animationFrame = 0
    loading.value = false
    return
  }
  shelfPartsCache.clear()
  shelfPartsRequestToken++
  const requestToken = ++layoutRequestToken
  partModelsRequestToken++;partModelDrawToken++;partsLoading.value=false;modelsPreparing.value=false
  const isCurrent = () => requestToken === layoutRequestToken && requestedWorkshop === workshopCode.value
  loading.value = true
  loadError.value='';loadProgress.value={phase:'layout',loaded:0,total:null,done:0,failed:0}
  try {
    const result = await getWarehouseLayout({ workshopCode: requestedWorkshop })
    if (!isCurrent()) return
    loadProgress.value.phase='staging'
    let points = []
    try {
      const spResult = await getStagingPoints({ workshopCode: requestedWorkshop })
      points = spResult.data || []
    } catch { /* Staging points are optional; retain the warehouse layout. */ }
    if (!isCurrent()) return
    layout.value = result.data
    if (Array.isArray(result.data?.workshops)) {
      const physicalWorkshops = result.data.workshops.filter(item => !embeddedMini.value || !usesTextPartLocation(item.code))
      if (physicalWorkshops.length) workshopOptions.value = physicalWorkshops
    }
    shelves.value = (result.data?.shelves || []).map(item => applyPhysicalShelfLayout(item, requestedWorkshop))
    stagingPoints.value = points
    if (selectedShelf.value) selectedShelf.value = shelves.value.find(item => item.id === selectedShelf.value.id) || null
    await nextTick()
    if (!isCurrent()) return
    if (!scene) initScene()
    if (scene) { drawRoom(); drawShelves() }
    // The room is usable before inventory and GLB requests have completed.
    if(isCurrent()){sceneReady.value=true;loading.value=false}
    await nextTick()
    if (partModelMode.value !== 'hidden') await loadPartModels()
  } catch(error){
    if(isCurrent())loadError.value=error.response?.data?.msg||error.message||'无法读取库位，请检查网络后重试'
    throw error
  } finally {
    if (isCurrent()) loading.value = false
  }
}

async function searchParts(keyword) {
  const requestToken = ++partSearchRequestToken
  const value = String(keyword || '').trim()
  if (!value) { partOptions.value = []; partSearching.value = false; return }
  partSearching.value = true
  try {
    const query = { searchKeyword: value, workshopCode: workshopCode.value }
    const isCurrent = () => requestToken === partSearchRequestToken
    if (usesTextPartLocation(query.workshopCode)) {
      const { data } = await getParts({ ...query, page: 1, pageSize: 20 })
      if (isCurrent()) partOptions.value = data || []
      return
    }
    const rows = await collectParts(getParts, query, isCurrent)
    if (isCurrent() && rows) {
      partOptions.value = rows.filter(part => shelves.value.some(shelf => partBelongsToShelf(part, shelf.shelfNo))).slice(0, 20)
    }
  } finally { if (requestToken === partSearchRequestToken) partSearching.value = false }
}

async function changeWorkshop() {
  resumeToken++;sceneReady.value=false;refreshError.value='';refreshing.value=false
  partModelsRequestToken++
  partSearchRequestToken++
  shelfPartsRequestToken++
  partModelDrawToken++
  partOptions.value = []
  partSearching.value = false
  shelfPartsLoading.value = false
  allLocatedParts.value = []
  activeGroup.value = ''
  selectedShelf.value = null
  clearPart()
  shelfParts.value = []
  shelfPartsError.value = ''
  if (partModelsRoot) disposeChildren(partModelsRoot)
  await loadLayout()
  if (!quRoom.value) { await nextTick(); resizeScene(); resumeAnimation() }
}

function choosePart(id) {
  const part = partOptions.value.find(item => item._id === id)
  if (part) locatePart(part)
}

function clearPart() {
  partLocationRequestToken++
  stockDetailToken++
  stockDetailVisible.value = false
  stockDetailLoading.value = false
  stockDetailError.value = false
  stockDetailCandidates.value = []
  selectedPart.value = null
  selectedPartId.value = ''
  if (markerRoot) disposeChildren(markerRoot)
  drawShelves()
}

async function setPartModelMode(mode) {
  if (mode === 'show') mode = ['all','normal','low'].includes(lastVisiblePartModelMode.value) ? lastVisiblePartModelMode.value : 'all'
  if (!['all','normal','low','hidden'].includes(mode)) return
  if (mode === partModelMode.value) return
  if (mode === 'hidden') {
    if (['all','normal','low'].includes(partModelMode.value)) lastVisiblePartModelMode.value = partModelMode.value
  } else lastVisiblePartModelMode.value = mode
  partModelsRequestToken += 1
  partModelMode.value = mode
  if (markerRoot) disposeChildren(markerRoot)
  if (mode === 'hidden') {
    partsLoading.value=false;loadError.value=''
    allLocatedParts.value = []
    partModelDrawToken++
    modelsPreparing.value=false
    if (partModelsRoot) disposeChildren(partModelsRoot)
    return
  }
  const requestedWorkshop=workshopCode.value
  const pending=loadPartModels(),requestedToken=partModelsRequestToken
  await pending
  if(nativeAndroid&&requestedToken===partModelsRequestToken&&requestedWorkshop===workshopCode.value&&mode===partModelMode.value&&!selectedShelf.value&&allLocatedParts.value.length){const location=resolvePartLocation(allLocatedParts.value[0]);const shelf=shelves.value.find(item=>Number(item.shelfNo)===Number(location.shelf));if(shelf)await selectShelf(shelf,true)}
}

async function loadPartModels() {
  const requestToken = ++partModelsRequestToken
  partModelDrawToken++
  const requestedMode = partModelMode.value
  const requestedWorkshop = workshopCode.value
  const isCurrent=()=>requestToken===partModelsRequestToken&&requestedMode===partModelMode.value&&requestedWorkshop===workshopCode.value
  partsLoading.value=true;modelsPreparing.value=false;loadError.value='';loadProgress.value={phase:'parts',loaded:0,total:null,done:0,failed:0}
  try{
  const rows = await collectParts(getParts, {
    workshopCode: requestedWorkshop,
    sort: 'codeAsc',
    ...(requestedMode === 'low' ? { lowStock: 1 } : requestedMode === 'normal' ? { stockStatus: 'normal' } : {})
  }, isCurrent, progress=>{if(isCurrent())loadProgress.value={...loadProgress.value,...progress}})
  if (!rows) return
  if (requestToken !== partModelsRequestToken || requestedMode === 'hidden') return
  allLocatedParts.value = rows.filter(hasFixedShelfLocation)
  await drawPartModels()
  }catch(error){if(isCurrent())loadError.value=error.response?.data?.msg||error.message||'无法读取备件，请重试';throw error}
  finally{if(isCurrent())partsLoading.value=false}
}

function modelUrlFor(part) {
  return warehouseModelUrl(part)
}

function modelScaleFor(part) {
  return part.categoryModelScale || 1
}

function modelFrontRotationFor(part) {
  return Number(part.categoryFrontRotationY) || 0
}



const STOCK_MODEL_COLORS = {
  normal: { color: 0x19a974, emissive: 0x075b40 },
  low: { color: 0xd9222f, emissive: 0x681018 },
  unconfigured: { color: 0x7f8da2, emissive: 0x283548 }
}

function stockModelColors(lowStock) {
  return STOCK_MODEL_COLORS[typeof lowStock==='string'?lowStock:lowStock?'low':'normal']
}

function partGeometry(part, width, height, depth) {
  // A diamond marks inventory location; it must not resemble a real spare part.
  return new THREE.OctahedronGeometry(Math.min(width,height,depth)*.18)
}

function loadCustomModel(url) {
  const absoluteUrl = new URL(url, window.location.origin).href
  if (!customModelCache.has(absoluteUrl)) {
    customModelCache.set(absoluteUrl, new Promise((resolve, reject) => {
      let settled=false
      const fail=error=>{if(settled)return;settled=true;clearTimeout(timer);customModelCache.delete(absoluteUrl);reject(error)}
      const timer=setTimeout(()=>fail(new Error('模型加载超时')),15000)
      gltfLoader.load(absoluteUrl, gltf => {
        try { if(settled)return;const geometry=flattenStockModel(gltf.scene);settled=true;clearTimeout(timer);resolve(geometry) }
        catch(error){fail(error)}
        finally { gltf.scene.traverse(node=>{node.geometry?.dispose?.();const materials=Array.isArray(node.material)?node.material:[node.material];materials.forEach(m=>{m?.map?.dispose?.();m?.dispose?.()})}) }
      }, undefined, fail)
    }))
  }
  return customModelCache.get(absoluteUrl)
}

async function replaceWithCustomModel(anchor, fallback, part, placement, shelf, dimensions, lowStock, drawToken, isCurrent = () => drawToken === partModelDrawToken) {
  const modelUrl = modelUrlFor(part)
  if (!modelUrl) return
  try {
    const geometry = await loadCustomModel(modelUrl)
    if (!isCurrent() || !anchor.parent) return
    if(!stockMaterialCache.has(lowStock)) { const colors=stockModelColors(lowStock); stockMaterialCache.set(lowStock,new THREE.MeshStandardMaterial({color:colors.color,emissive:colors.emissive,emissiveIntensity:.34,roughness:.58,metalness:.08})) }
    const model = new THREE.Mesh(geometry,stockMaterialCache.get(lowStock))
    model.userData.sharedStockModel=true
    model.userData.stockParts=fallback.userData.stockParts
    // Present each model's saved front toward the default overview camera.
    model.rotation.y = overviewModelRotation(modelFrontRotationFor(part), shelf.position.rotationY || 0)
    model.updateMatrixWorld(true)
    const initialBox = new THREE.Box3().setFromObject(model)
    const initialSize = initialBox.getSize(new THREE.Vector3())
    const scale = modelFitScale(initialSize, dimensions, modelScaleFor(part))
    if (!scale) throw new Error('模型尺寸无效')
    model.scale.multiplyScalar(scale)
    model.updateMatrixWorld(true)
    const fittedBox = new THREE.Box3().setFromObject(model)
    const center = fittedBox.getCenter(new THREE.Vector3())
    model.position.set(
      fallback.position.x - center.x,
      placement.shelfSurfaceY - fittedBox.min.y,
      fallback.position.z - center.z
    )
    anchor.remove(fallback)
    fallback.geometry?.dispose()
    fallback.material?.dispose()
    anchor.add(model)
    return true
  } catch (error) {
    if (!isCurrent() || !anchor.parent) return
    console.warn(`3D模型加载失败，保留库存占位标记：${modelUrl}`, error)
    return false
    // 自包含 GLB 加载失败时保留中性库存占位标记，避免货位空白。
  }
}

async function drawPartModels() {
  if (!partModelsRoot) return
  const drawToken = ++partModelDrawToken
  if (partModelMode.value === 'hidden') { disposeChildren(partModelsRoot); modelsPreparing.value=false; return }
  const preparedRoot = new THREE.Group()
  modelsPreparing.value=true
  try {
  const groupedParts = new Map()
  for (const part of allLocatedParts.value) {
    const location = resolvePartLocation(part)
    const shelf = shelves.value.find(item => Number(item.shelfNo) === Number(location.shelf))
    if (!shelf || !shelfMatchesFilter(shelf, activeGroup.value)) continue
    // 库存范围作用于全库，不应因用户刚刚点击过某个货架或层数而缩小范围。
    const groupKey = `${shelf.id}:${location.position}:${location.layer}:${location.location}`
    const group = groupedParts.get(groupKey)
    if (group) {
      group.parts.push(part)
      if (!modelUrlFor(group.representative) && modelUrlFor(part)) group.representative = part
      if (String(part._id) === String(selectedPart.value?._id)) group.representative = part
    } else groupedParts.set(groupKey, { shelf, location, representative: part, parts: [part] })
  }
  const pendingModels=[]
  loadProgress.value={phase:'models',loaded:0,total:groupedParts.size,done:0,failed:0}
  for (const group of groupedParts.values()) {
    const { shelf, location } = group
    const part = group.parts.find(item => String(item._id) === String(selectedPart.value?._id)) || group.representative
    const placement = getPartMarkerPlacement(shelf, part)
    const { width, height, depth } = slotModelBounds({
      usableWidth: placement.usableWidth, slots: placement.slots,
      depth: shelf.size.depth, layerHeight: placement.layerHeight, sideZ: placement.z
    })
    const healthKeys=group.parts.map(item=>stockHealth(item).key)
    const low = healthKeys.some(key=>key==='zero'||key==='low')?'low':healthKeys.includes('unconfigured')?'unconfigured':'normal'
    const status = stockModelColors(low)
    const material = new THREE.MeshStandardMaterial({
      color: status.color,
      wireframe: true, transparent: true, opacity: .7,
      emissive: status.emissive,
      emissiveIntensity: 0.34,
      roughness: 0.58,
      metalness: 0.08
    })
    const model = new THREE.Mesh(partGeometry(part, width, height, depth), material)
    model.position.set(
      Math.min(Math.max(placement.x, -shelf.size.width / 2 + width / 2 + 0.08), shelf.size.width / 2 - width / 2 - 0.08),
      placement.shelfSurfaceY + height / 2,
      Math.min(Math.max(placement.z, -shelf.size.depth / 2 + depth / 2 + 0.08), shelf.size.depth / 2 - depth / 2 - 0.08)
    )
    // Fit the neutral fallback to the same slot envelope.
    const fallbackBox = new THREE.Box3().setFromObject(model)
    const fallbackScale = modelFitScale(fallbackBox.getSize(new THREE.Vector3()), { width, height, depth })
    model.scale.multiplyScalar(fallbackScale || 1)
    model.updateMatrixWorld(true)
    const restingBox = new THREE.Box3().setFromObject(model)
    model.position.y += placement.shelfSurfaceY - restingBox.min.y
    const anchor = new THREE.Group()
    anchor.position.set(shelf.position.x, 0, shelf.position.z)
    anchor.rotation.y = Number(shelf.position.rotationY || 0)
    model.userData.stockParts=group.parts
    anchor.userData.stockParts=group.parts
    anchor.add(model)
    preparedRoot.add(anchor)
    pendingModels.push(async()=>{const result=await replaceWithCustomModel(anchor, model, part, placement, shelf, { width, height, depth }, low, drawToken);if(drawToken===partModelDrawToken){loadProgress.value.done++;if(result===false)loadProgress.value.failed++}})
  }
  disposeChildren(partModelsRoot)
  while(preparedRoot.children.length)partModelsRoot.add(preparedRoot.children[0])
  await streamModelJobs(pendingModels,{isCurrent:()=>drawToken===partModelDrawToken&&partModelMode.value!=='hidden'})
  if(drawToken!==partModelDrawToken || partModelMode.value==='hidden')return
  instanceStockModels(partModelsRoot)
  // Slot markers are visible while remote models arrive.
  loadProgress.value.phase='render'
  } finally {
    disposeChildren(preparedRoot)
    if(drawToken===partModelDrawToken)modelsPreparing.value=false
  }
}

async function locatePart(part, requestToken = ++partLocationRequestToken, preserveCamera = false) {
  if (!canSwitchStockWorkshop && part.workshopCode !== workshopCode.value) return ElMessage.warning('该备件不在当前车间查询范围')
  if (usesTextPartLocation(part.workshopCode)) return openTextInventory(part.workshopCode, part._id)
  if (!hasFixedShelfLocation(part)) {
    clearPart()
    ElMessage.info('该备件暂无固定货位，已打开台账位置')
    return openTextInventory(part.workshopCode, part._id)
  }
  stockDetailToken++
  stockDetailVisible.value = false
  stockDetailLoading.value = false
  const isCurrent = () => requestToken === partLocationRequestToken
  selectedPart.value = part
  allLocatedParts.value = allLocatedParts.value.map(item => String(item._id) === String(part._id) ? part : item)
  selectedPartId.value = part._id
  if (!partOptions.value.some(item => item._id === part._id)) partOptions.value = [part, ...partOptions.value]
  const location = resolvePartLocation(part)
  if (part.workshopCode && part.workshopCode !== workshopCode.value) {
    workshopCode.value = part.workshopCode
    await loadLayout()
    if (!isCurrent()) return
  }
  const shelf = shelves.value.find(item => partBelongsToShelf(part, item.shelfNo))
  if (!shelf) {
    clearPart()
    ElMessage.info('当前 3D 布局没有此货架，已打开台账位置')
    return openTextInventory(part.workshopCode, part._id)
  }
  activeGroup.value = ''
  panelMode.value = 'parts'
  const shelfSelection=selectShelf(shelf, false, false, false)
  const targetLayer = Number(location.layer)
  if (!selectedLayers.value.includes(targetLayer)) selectedLayers.value = [targetLayer]
  drawShelves()
  drawPartModels()
  drawPartMarker(shelf, part)
  if(!preserveCamera)focusPart(shelf, part)
  stockDetailCandidates.value=allLocatedParts.value.filter(item=>String(item.locationCode||item.location)===String(part.locationCode||part.location) && Number(resolvePartLocation(item).shelf)===Number(location.shelf) && Number(resolvePartLocation(item).position)===Number(location.position) && Number(resolvePartLocation(item).layer)===Number(location.layer))
  stockDetailVisible.value=true;sidePanelCollapsed.value=false
  await Promise.allSettled([shelfSelection,loadStockDetail(part)])
  if (!isCurrent()) return
  await nextTick();resizeScene()
}

async function locatePartById(id) {
  const value = String(id || '').trim()
  if (!value) return
  const requestToken = ++partLocationRequestToken
  const result = await getPart(value)
  if (requestToken !== partLocationRequestToken || !result.data) return
  partOptions.value = [result.data, ...partOptions.value.filter(item => item._id !== result.data._id)]
  await locatePart(result.data, requestToken)
}

async function selectShelf(shelf, focus = true, clearLocatedPart = true, resetLayers = true) {
  if (clearLocatedPart) partLocationRequestToken++
  const requestToken = ++shelfPartsRequestToken
  selectedShelf.value = shelf
  panelMode.value = 'parts'
  if (sidePanelCollapsed.value) {
    sidePanelCollapsed.value = false
    nextTick(resizeScene)
  }
  if (resetLayers) selectAllLayers()
  if (clearLocatedPart && !partBelongsToShelf(selectedPart.value || {}, shelf.shelfNo)) {
    clearPart()
  }
  drawShelves()
  if (selectedPart.value && partBelongsToShelf(selectedPart.value, shelf.shelfNo)) drawPartMarker(shelf, selectedPart.value)
  if (focus) focusShelf(shelf)
  const requestedWorkshop=workshopCode.value,cacheKey=`${requestedWorkshop}:${shelf.shelfNo}`
  const isCurrent=()=>requestToken===shelfPartsRequestToken && selectedShelf.value?.id===shelf.id && workshopCode.value===requestedWorkshop
  shelfParts.value = shelfPartsCache.peek(cacheKey) || []
  shelfPartsError.value = ''
  if (shelf.shelfNo == null) { shelfPartsLoading.value = false; return }
  shelfPartsLoading.value = true
  try {
    const rows=await shelfPartsCache.get(cacheKey,()=>collectParts(getParts,{shelf:shelf.shelfNo,workshopCode:requestedWorkshop,sort:'codeAsc'},()=>requestedWorkshop===workshopCode.value))
    if(isCurrent())shelfParts.value=rows
  } catch(error) {
    if(isCurrent()){shelfParts.value=[];shelfPartsError.value=error?.message||'货架备件加载失败，请重试'}
  } finally {
    if (requestToken === shelfPartsRequestToken) shelfPartsLoading.value = false
  }
}

function locationLink() {
  if (!selectedPart.value) return ''
  const url = new URL('/warehouse-3d', window.location.origin)
  url.searchParams.set('partId', selectedPart.value._id)
  return url.toString()
}

async function openQr() {
  if (!selectedPart.value) return
  qrDataUrl.value = await QRCode.toDataURL(locationLink(), { width: 300, margin: 2, color: { dark: '#172033', light: '#ffffff' } })
  qrVisible.value = true
}

async function copyLocationLink() {
  try { await navigator.clipboard.writeText(locationLink()); ElMessage.success('定位链接已复制') }
  catch { ElMessage.warning('浏览器未允许复制，请手动复制地址栏链接') }
}

function downloadQr() {
  if (!qrDataUrl.value) return
  const anchor = document.createElement('a')
  anchor.href = qrDataUrl.value
  anchor.download = `${selectedPart.value?.materialCode || '备件'}-定位二维码.png`
  anchor.click()
}

function setGroup(group) {
  activeGroup.value = group
  panelMode.value = 'shelves'
  drawShelves()
  if (selectedShelf.value && !shelfMatchesFilter(selectedShelf.value, group)) selectedShelf.value = null
}

function toggleSidePanel() {
  stockDetailVisible.value=false
  sidePanelCollapsed.value = !sidePanelCollapsed.value
  nextTick(() => {
    window.setTimeout(resizeScene, 30)
    window.setTimeout(resizeScene, 280)
  })
}


function stagingStyle(sp) {
  const { x, y } = planPosition(sp.position)
  return {
    left: `${((x + roomWidth.value / 2) / roomWidth.value) * 100}%`,
    top: `${((roomDepth.value / 2 + y) / roomDepth.value) * 100}%`
  }
}

function initScene() {
  if (!stage.value) return
  try {
    scene = new THREE.Scene()
    scene.background = new THREE.Color(0xf4f5f7)
    scene.fog = new THREE.Fog(0xf4f5f7, 55, 130)
    camera = new THREE.PerspectiveCamera(43, 1, 0.1, 200)
    camera.up.set(0, viewMode.value==='top'?0:1, viewMode.value==='top'?1:0)
    camera.position.copy(overviewCameraPosition(viewMode.value))

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    const mobileGraphics = window.matchMedia('(max-width: 680px), (pointer: coarse)').matches
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    stage.value.appendChild(renderer.domElement)

    labelRenderer = new CSS2DRenderer()
    labelRenderer.domElement.className = 'label-layer'
    stage.value.appendChild(labelRenderer.domElement)

    controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = viewMode.value !== 'top'
    controls.dampingFactor = 0.08
    controls.enableRotate = viewMode.value !== 'top'
    controls.enablePan = true
    controls.touches.ONE = viewMode.value==='top'?THREE.TOUCH.PAN:THREE.TOUCH.ROTATE
    controls.mouseButtons.LEFT = viewMode.value==='top'?THREE.MOUSE.PAN:THREE.MOUSE.ROTATE
    controls.touches.TWO = THREE.TOUCH.DOLLY_PAN
    controls.rotateSpeed = 0.72
    controls.zoomSpeed = 0.9
    controls.screenSpacePanning = true
    controls.minDistance = 2.1
    controls.maxDistance = Math.max(72, overviewCameraPosition('perspective').distanceTo(overviewTarget()) * 1.4)
    controls.maxPolarAngle = Math.PI / 2.03
    controls.target.copy(overviewTarget())

    scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa4b2, 2.2))
    const sun = new THREE.DirectionalLight(0xffffff, 3.1)
    sun.position.set(-8, 18, -12)
    sun.castShadow = true
    const shadowResolution = mobileGraphics ? 1024 : 2048
    sun.shadow.mapSize.set(shadowResolution, shadowResolution)
    sun.shadow.camera.left = -16
    sun.shadow.camera.right = 16
    sun.shadow.camera.top = 24
    sun.shadow.camera.bottom = -24
    scene.add(sun)

    roomRoot = new THREE.Group()
    shelfRoot = new THREE.Group()
    markerRoot = new THREE.Group()
    partModelsRoot = new THREE.Group()
    scene.add(roomRoot, shelfRoot, partModelsRoot, markerRoot)
    drawRoom()
    raycaster = new THREE.Raycaster()
    pointer = new THREE.Vector2()
    renderer.domElement.addEventListener('pointerdown', onStagePointerDown)
    renderer.domElement.addEventListener('pointerup', onStageClick)
    renderer.domElement.addEventListener('pointercancel', onStagePointerCancel)
    renderer.domElement.addEventListener('contextmenu', preventStageContextMenu)
    renderer.domElement.addEventListener('auxclick', preventStageAuxClick)
    renderer.domElement.addEventListener('wheel', onStageWheel, { capture: true, passive: false })
    renderer.domElement.addEventListener('dblclick', resetPerspectiveView)
    resizeObserver = new ResizeObserver(resizeScene)
    resizeObserver.observe(stage.value)
    resizeScene()
    animate()
  } catch (error) {
    webglError.value = true
    console.error('3D scene initialization failed', error)
  }
}

function drawRoom() {
  if (!roomRoot) return
  disposeChildren(roomRoot)
  const width = roomWidth.value
  const depth = roomDepth.value
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshStandardMaterial({ color: 0xe8e9eb, roughness: 0.95 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  roomRoot.add(floor)
  const divisions = Math.max(Math.round(Math.max(width, depth)), 8)
  const grid = new THREE.GridHelper(Math.max(width, depth), divisions, 0xcbd0d8, 0xdde1e6)
  grid.scale.set(width / Math.max(width, depth), 1, depth / Math.max(width, depth))
  grid.position.y = 0.008
  roomRoot.add(grid)
  const rawGrainDirection = workshopCode.value === 'raw_grain'
  // Keep the direction cue on clear floor behind the first row of racks.
  const directionOrigin = new THREE.Vector3(-width / 2 + 1.25, 0.08, -depth / 2 + (rawGrainDirection ? 0.3 : 1.4))
  const direction = eastVector()
  const directionArrow = new THREE.ArrowHelper(direction, directionOrigin, 2.2, 0xc91f2c, 0.5, 0.28)
  directionArrow.line.material.depthTest = false
  directionArrow.cone.material.depthTest = false
  directionArrow.renderOrder = 6
  roomRoot.add(directionArrow)
  const eastLabel = document.createElement('div')
  eastLabel.className = 'east-label-3d'
  eastLabel.textContent = '东'
  const eastLabelObject = new CSS2DObject(eastLabel)
  eastLabelObject.position.copy(directionOrigin).add(direction.clone().multiplyScalar(rawGrainDirection ? 1.3 : 2.55)).add(new THREE.Vector3(0, 0.18, 0))
  roomRoot.add(eastLabelObject)
  addRoomWalls(roomRoot)
}

function addRoomWalls(root) {
  const room = currentRoom.value
  const width = roomWidth.value
  const depth = roomDepth.value
  const halfWidth = width / 2
  const halfDepth = depth / 2
  const wallHeight = Number(room.height) || 4.2
  const entranceWall = room.entranceWall || 'west'
  const wallSpan = ['west', 'east'].includes(entranceWall) ? depth : width
  const entranceWidth = Math.min(Math.max(Number(room.entranceWidth) || 2.6, 0.8), wallSpan - 0.3)
  const maxOffset = Math.max(wallSpan / 2 - entranceWidth / 2, 0)
  const entranceCenter = Math.max(-maxOffset, Math.min(maxOffset, Number(room.entranceOffset) || 0))
  const openingStart = entranceCenter - entranceWidth / 2
  const openingEnd = entranceCenter + entranceWidth / 2
  const wallMaterial = new THREE.MeshStandardMaterial({ color: 0xf9fafb, transparent: true, opacity: 0.88, roughness: 1 })
  const addWall = (wall, start, end) => {
    if (end - start < 0.05) return
    const vertical = ['west', 'east'].includes(wall)
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(vertical ? 0.12 : end - start, wallHeight, vertical ? end - start : 0.12),
      wallMaterial.clone()
    )
    mesh.position.set(
      vertical ? (wall === 'west' ? -halfWidth : halfWidth) : (start + end) / 2,
      wallHeight / 2,
      vertical ? (start + end) / 2 : (wall === 'north' ? halfDepth : -halfDepth)
    )
    mesh.receiveShadow = true
    root.add(mesh)
  }
  // 仅保留带入口的墙面，其他三面开放，避免遮挡货架与备件模型。
  addWall(entranceWall, -wallSpan / 2, openingStart)
  addWall(entranceWall, openingEnd, wallSpan / 2)

  const threshold = new THREE.Mesh(
    new THREE.BoxGeometry(['west', 'east'].includes(entranceWall) ? 0.28 : entranceWidth, 0.025, ['west', 'east'].includes(entranceWall) ? entranceWidth : 0.28),
    new THREE.MeshBasicMaterial({ color: 0x16a36f })
  )
  threshold.position.set(
    entranceWall === 'west' ? -halfWidth : entranceWall === 'east' ? halfWidth : entranceCenter,
    0.055,
    entranceWall === 'north' ? halfDepth : entranceWall === 'south' ? -halfDepth : entranceCenter
  )
  root.add(threshold)

  const label = document.createElement('div')
  label.className = 'entrance-label-3d'
  label.textContent = '入口'
  const entranceLabel = new CSS2DObject(label)
  entranceLabel.position.copy(threshold.position).add(new THREE.Vector3(0, 0.42, 0))
  root.add(entranceLabel)
}

function drawShelves() {
  if (!shelfRoot) return
  disposeChildren(shelfRoot)
  clickableMeshes.length = 0
  for (const shelf of shelves.value) {
    const hiddenByFilter = !shelfMatchesFilter(shelf, activeGroup.value)
    const selected = selectedShelf.value?.id === shelf.id
    const located = selectedPart.value && partBelongsToShelf(selectedPart.value, shelf.shelfNo)
    const group = createShelf(shelf, selected || located, hiddenByFilter)
    shelfRoot.add(group)
  }
  drawStagingPoints()
}

function drawStagingPoints() {
  if (!shelfRoot) return
  const oldMarkers = shelfRoot.children.filter(c => c.userData.stagingPoint)
  oldMarkers.forEach(c => { shelfRoot.remove(c); c.traverse(obj => { if (obj.geometry) obj.geometry.dispose(); if (obj.material) obj.material.dispose?.() }) })
  for (const sp of stagingPoints.value) {
    const group = new THREE.Group()
    group.position.set(sp.position.x, 0, sp.position.z)
    group.userData.stagingPoint = sp
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.9, 16),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.3, roughness: 0.5, emissive: 0x78350f, emissiveIntensity: 0.15 })
    )
    cone.position.y = 0.45
    cone.castShadow = true
    group.add(cone)
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.7, 24),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.02
    group.add(ring)
    const labelDiv = document.createElement('div')
    labelDiv.className = 'staging-label'
    labelDiv.textContent = sp.name
    labelDiv.style.cssText = 'padding:3px 8px;border-radius:6px;background:#fef3c7;color:#92400e;font-size:13px;font-weight:600;white-space:nowrap;pointer-events:none;border:1px solid #fcd34d'
    const label = new CSS2DObject(labelDiv)
    label.position.set(0, 1.2, 0)
    group.add(label)
    shelfRoot.add(group)
  }
}

function createShelf(shelf, highlighted, hiddenByFilter) {
  const group = new THREE.Group()
  group.position.set(shelf.position.x, 0, shelf.position.z)
  group.rotation.y = Number(shelf.position.rotationY || 0)
  group.userData.shelf = shelf
  group.visible = !hiddenByFilter
  const width = shelf.size.width
  const depth = shelf.size.depth
  const height = shelf.size.height
  // 未选货架保持蓝色；选中或定位的货架用黄色，与备件红/绿库存状态区分。
  const frameColor = new THREE.Color(highlighted ? 0xf5b51b : 0x1875b8)
  const boardColor = new THREE.Color(highlighted ? 0xffd65a : 0x439ed1)
  const frameMaterial = new THREE.MeshStandardMaterial({ color: frameColor, metalness: 0.34, roughness: 0.42 })
  const boardMaterial = new THREE.MeshStandardMaterial({ color: boardColor, metalness: 0.26, roughness: 0.58 })
  const postSize = 0.1
  for (const x of [-width / 2, width / 2]) {
    for (const z of [-depth / 2, depth / 2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(postSize, height, postSize), frameMaterial.clone())
      post.position.set(x, height / 2, z)
      post.castShadow = true
      post.userData.shelf = shelf
      post.userData.locatorPost = true
      group.add(post)
      clickableMeshes.push(post)
    }
  }
  const levels = COMMON_SHELF_LEVELS
  for (let layer = 1; layer <= levels; layer += 1) {
    const y = layerLocalY(height, levels, layer) - 0.04
    const board = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.08, depth + 0.08), boardMaterial.clone())
    board.position.y = y
    board.receiveShadow = true
    board.castShadow = layer === levels
    board.userData.shelf = shelf
    group.add(board)
    clickableMeshes.push(board)
  }
  for (const x of [-width / 2, width / 2]) {
    const brace = createBrace(
      new THREE.Vector3(x, 0.24, -depth / 2),
      new THREE.Vector3(x, height - 0.24, depth / 2),
      frameMaterial.clone(),
      shelf
    )
    group.add(brace)
    clickableMeshes.push(brace)
  }

  const nameplates = createShelfNameplate(shelf, highlighted, width, depth)
  nameplates.position.set(0, height - 0.23, 0)
  for (const plate of nameplates.children) {
    plate.userData.shelf = shelf
    clickableMeshes.push(plate)
  }
  group.add(nameplates)
  return group
}

function createBrace(start, end, material, shelf) {
  const direction = new THREE.Vector3().subVectors(end, start)
  const length = direction.length()
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.07, length, 0.07), material)
  brace.position.copy(start).add(end).multiplyScalar(0.5)
  brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
  brace.castShadow = true
  brace.userData.shelf = shelf
  return brace
}

function createShelfNameplate(shelf, highlighted, shelfWidth, shelfDepth) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const context = canvas.getContext('2d')
  const background = shelf.isVendor ? VENDOR_SIGN_COLOR : areaColor(shelf.workshopGroup)
  const foreground = '#ffffff'
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = background
  drawRoundedRect(context, 10, 10, 1004, 246, 42)
  context.fill()
  context.strokeStyle = highlighted ? '#ffd34f' : 'rgba(255,255,255,.72)'
  context.lineWidth = highlighted ? 14 : 8
  drawRoundedRect(context, 18, 18, 996, 238, 36)
  context.stroke()

  const numberText = displayPositionNumber(shelf.shelfNo)
  const title = shelf.customName && shelf.customName !== '未命名'
    ? `${numberText} · ${shelf.customName}`
    : shelf.displayName
  context.fillStyle = foreground
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  setFittedFont(context, title, 870, 82, 48)
  context.fillText(title, 512, 108)
  context.globalAlpha = 0.78
  context.font = '600 40px "Microsoft YaHei", "PingFang SC", sans-serif'
  const subtitle = shelf.isVendor ? `${shelf.workshopGroup}（含厂家备件） · ${shelf.partsCount} 条` : `${shelf.workshopGroup} · ${shelf.partsCount} 条`
  context.fillText(subtitle, 512, 184)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = Math.min(renderer?.capabilities?.getMaxAnisotropy?.() || 1, 8)
  const plateWidth = Math.min(Math.max(shelfWidth * 0.68, 2.15), 3.15)
  const geometry = new THREE.PlaneGeometry(plateWidth, 0.64)
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.FrontSide, depthTest: true, depthWrite: true })
  const front = new THREE.Mesh(geometry, material)
  front.position.z = shelfDepth / 2 + 0.075
  const back = new THREE.Mesh(geometry.clone(), material.clone())
  back.position.z = -shelfDepth / 2 - 0.075
  back.rotation.y = Math.PI
  const group = new THREE.Group()
  group.add(front, back)
  return group
}

function drawRoundedRect(context, left, top, right, bottom, radius) {
  context.beginPath()
  context.moveTo(left + radius, top)
  context.lineTo(right - radius, top)
  context.quadraticCurveTo(right, top, right, top + radius)
  context.lineTo(right, bottom - radius)
  context.quadraticCurveTo(right, bottom, right - radius, bottom)
  context.lineTo(left + radius, bottom)
  context.quadraticCurveTo(left, bottom, left, bottom - radius)
  context.lineTo(left, top + radius)
  context.quadraticCurveTo(left, top, left + radius, top)
  context.closePath()
}

function setFittedFont(context, text, maxWidth, initialSize, minimumSize) {
  let size = initialSize
  do {
    context.font = `700 ${size}px "Microsoft YaHei", "PingFang SC", sans-serif`
    if (context.measureText(text).width <= maxWidth) break
    size -= 2
  } while (size > minimumSize)
}

function getPartMarkerPlacement(shelf, part) {
  const location = resolvePartLocation(part)
  const levels = COMMON_SHELF_LEVELS
  const layer = Math.min(Math.max(Number(location.layer || 1), 1), levels)
  // 每一侧、每一层的货位号都是独立序列。不能使用整座货架的最大货位号，
  // 否则货位较少的层只会挤在半截货架上。接口容量和当前已加载备件互为兜底。
  const slots = slotCapacityForLocation(shelf, part, [...allLocatedParts.value, ...shelfParts.value])
  const slot = Math.min(Math.max(Number(location.location || 1), 1), slots)
  const usableWidth = Math.max(shelf.size.width - 0.82, 0.32)
  const x = sideAwareSlotLocalX(usableWidth, slots, slot, location.position)
  const layerHeight = (shelf.size.height - 0.25) / levels
  const markerHeight = Math.min(Math.max(layerHeight * 0.28, 0.12), 0.3)
  const shelfSurfaceY = layerLocalY(shelf.size.height, levels, layer, workshopCode.value)
  const y = shelfSurfaceY + markerHeight / 2
  const z = sideLocalZ(shelf.size.depth, location.position)
  const sideDirection = String(location.position) === '2' ? -1 : 1
  return { location, levels, layer, slots, slot, x, y, z, sideDirection, layerHeight, markerHeight, shelfSurfaceY, usableWidth }
}

function shelfLocalToWorld(shelf, localPosition) {
  return localPosition
    .clone()
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), Number(shelf.position.rotationY || 0))
    .add(new THREE.Vector3(shelf.position.x, 0, shelf.position.z))
}

function drawPartMarker(shelf, part) {
  if (!markerRoot) return
  disposeChildren(markerRoot)
  const placement = getPartMarkerPlacement(shelf, part)
  const markerAnchor = new THREE.Group()
  markerAnchor.position.set(shelf.position.x, 0, shelf.position.z)
  markerAnchor.rotation.y = Number(shelf.position.rotationY || 0)

  const label = document.createElement('div')
  label.className = 'part-location-card'
  const labelKicker = document.createElement('span')
  labelKicker.textContent = [part.materialCode || '备件位置',placement.location.locationCode].filter(Boolean).join(' · ')
  const labelTitle = document.createElement('strong')
  labelTitle.textContent = shelf.displayName || shelfLabel(placement.location.shelf)
  const labelPosition = document.createElement('small')
  labelPosition.textContent = `${sideText(placement.location.position)} · ${placement.layer}层 · ${displayPositionNumber(placement.location.location)}货位`
  label.append(labelKicker, labelTitle, labelPosition)
  const labelObject = new CSS2DObject(label)
  labelObject.position.set(placement.x, placement.y, placement.z)
  bindStockLocator(labelObject, markerAnchor, part, placement, partModelsRoot, clickableMeshes, raycaster, () => {
    setView('perspective')
    focusPart(shelf,part,true)
  })
  markerAnchor.add(labelObject)
  markerRoot.add(markerAnchor)

}

function onStagePointerDown(event) {
  if (!stagePointers.size) multiPointerGesture = false
  stagePointers.add(event.pointerId)
  if (stagePointers.size > 1) multiPointerGesture = true
  if (!multiPointerGesture) pointerStart = { x: event.clientX, y: event.clientY, button: event.button, pointerId: event.pointerId }
  if (event.button === 2) {
    event.preventDefault()
    renderer?.domElement?.setPointerCapture?.(event.pointerId)
  }
}

function onStageClick(event) {
  stagePointers.delete(event.pointerId)
  if (multiPointerGesture) {
    if (!stagePointers.size) { multiPointerGesture = false; pointerStart = null }
    return
  }
  if (!renderer || !camera || !stage.value) return
  if (!pointerStart || pointerStart.pointerId !== event.pointerId) return
  const moved = pointerStart && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) > 6
  const button = pointerStart?.button ?? event.button
  pointerStart = null
  if (button !== 0) {
    event.preventDefault()
    event.stopPropagation()
    return
  }
  if (moved) return
  const rect = renderer.domElement.getBoundingClientRect()
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
  raycaster.setFromCamera(pointer, camera)
  const hit = raycaster.intersectObjects([...clickableMeshes, partModelsRoot].filter(Boolean), true)[0]
  const parts=stockPartsForHit(hit)
  if(parts.length) { cameraAnimation=null;locatePart(parts.find(part=>String(part._id)===String(selectedPart.value?._id)) || parts[0],undefined,true); return }
  if (hit?.object?.userData?.shelf) { stockDetailVisible.value=false;selectShelf(hit.object.userData.shelf, true) }
}

function onStagePointerCancel(event) {
  stagePointers.delete(event.pointerId)
  if (!stagePointers.size) multiPointerGesture = false
  pointerStart = null
}

function preventStageContextMenu(event) {
  event.preventDefault()
  event.stopPropagation()
}

function preventStageAuxClick(event) {
  event.preventDefault()
  event.stopPropagation()
}

function onStageWheel(event) {
  if (!controls || event.ctrlKey) return
  // 普通滚轮继续滚动页面；只有 Ctrl+滚轮才缩放3D，避免大画布把页面锁住。
  controls.enableZoom = false
  queueMicrotask(() => { if (controls) controls.enableZoom = true })
}

function resetPerspectiveView() {
  return setView('perspective', true)
}

function focusShelf(shelf) {
  if (!camera || !controls) return
  const target = new THREE.Vector3(shelf.position.x, 1.35, shelf.position.z)
  const isTop = viewMode.value === 'top'
  camera.up.set(0, isTop ? 0 : 1, isTop ? 1 : 0)
  const destination = isTop
    ? new THREE.Vector3(target.x, 30, target.z + 0.01)
    : target.clone().add(new THREE.Vector3(-14, 9.85, -16.5))
  cameraAnimation = { start: performance.now(), duration: 720, fromPosition: camera.position.clone(), toPosition: destination, fromTarget: controls.target.clone(), toTarget: target }
}

function focusPart(shelf, part, face = false) {
  if (!camera || !controls) return
  const placement = getPartMarkerPlacement(shelf, part)
  const target = shelfLocalToWorld(shelf, new THREE.Vector3(placement.x, placement.y, placement.z))
  const isTop = viewMode.value === 'top'
  camera.up.set(0, isTop ? 0 : 1, isTop ? 1 : 0)
  // Search may move closer, but preserve the user's current azimuth.
  const direction=camera.position.clone().sub(controls.target);direction.y=0
  if(direction.lengthSq()<.001)direction.set(0,0,1)
  direction.normalize()
  if (face) direction.set(0,0,placement.sideDirection).applyAxisAngle(new THREE.Vector3(0,1,0),Number(shelf.position.rotationY || 0))
  const aisleDistance = shelf.size.depth * 0.5 + 2.15
  const destination = isTop
    ? new THREE.Vector3(target.x, 30, target.z + 0.01)
    : target.clone().addScaledVector(direction, face ? 2.2 : aisleDistance).add(new THREE.Vector3(0, face ? .05 : .32, 0))
  cameraAnimation = { start: performance.now(), duration: 760, fromPosition: camera.position.clone(), toPosition: destination, fromTarget: controls.target.clone(), toTarget: target }
}

function setView(mode, resetTarget = false) {
  if (!['perspective','top'].includes(mode)) return
  viewMode.value = mode
  if (!camera || !controls) return
  const isTop = mode === 'top'
  controls.enableRotate = !isTop
  controls.enableDamping = !isTop
  if (controls.touches) controls.touches.ONE = isTop ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE
  if (controls.mouseButtons) controls.mouseButtons.LEFT = isTop ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE
  if (isTop) controls.update?.()
  const target = !resetTarget && selectedShelf.value
    ? new THREE.Vector3(selectedShelf.value.position.x, 1.2, selectedShelf.value.position.z)
    : overviewTarget()
  camera.up.set(0, mode === 'top' ? 0 : 1, mode === 'top' ? 1 : 0)
  const destination = resetTarget || !selectedShelf.value
    ? overviewCameraPosition(mode, target)
    : mode === 'top'
      ? new THREE.Vector3(target.x, 30, target.z + 0.01)
      : target.clone().add(new THREE.Vector3(-14, 9.85, -16.5))
  cameraAnimation = { start: performance.now(), duration: 800, fromPosition: camera.position.clone(), toPosition: destination, fromTarget: controls.target.clone(), toTarget: target }
}

function animate(time = performance.now()) {
  if(!sceneActive || document.hidden){animationFrame=0;return}
  animationFrame = requestAnimationFrame(animate)
  if (cameraAnimation) {
    const progress = Math.min((time - cameraAnimation.start) / cameraAnimation.duration, 1)
    const eased = 1 - Math.pow(1 - progress, 3)
    camera.position.lerpVectors(cameraAnimation.fromPosition, cameraAnimation.toPosition, eased)
    controls.target.lerpVectors(cameraAnimation.fromTarget, cameraAnimation.toTarget, eased)
    if (progress >= 1) cameraAnimation = null
  }
  controls?.update()
  renderer?.render(scene, camera)
  labelRenderer?.render(scene, camera)
}

function resizeScene() {
  if (!sceneActive || !stage.value?.clientWidth || !stage.value?.clientHeight || !camera || !renderer || !labelRenderer) return
  const width = Math.max(stage.value.clientWidth, 1)
  const height = Math.max(stage.value.clientHeight, 1)
  const aspect = width / height
  if (previousStageAspect && controls) {
    const ratio = stageFramingScale(aspect) / stageFramingScale(previousStageAspect)
    camera.position.sub(controls.target).multiplyScalar(ratio).add(controls.target)
    if (cameraAnimation) {
      cameraAnimation.fromPosition.sub(cameraAnimation.fromTarget).multiplyScalar(ratio).add(cameraAnimation.fromTarget)
      cameraAnimation.toPosition.sub(cameraAnimation.toTarget).multiplyScalar(ratio).add(cameraAnimation.toTarget)
    }
    controls.maxDistance = Math.max(72, overviewCameraPosition('perspective').distanceTo(overviewTarget()) * 1.4)
  }
  previousStageAspect = aspect
  camera.aspect = aspect
  camera.updateProjectionMatrix()
  renderer.setSize(width, height, true)
  labelRenderer.setSize(width, height)
}

function disposeChildren(parent) {
  while (parent.children.length) {
    const child = parent.children[parent.children.length - 1]
    parent.remove(child)
    child.traverse?.(node => {
      if(node.userData?.sharedStockModel){node.dispose?.();return}
      node.geometry?.dispose?.()
      if (Array.isArray(node.material)) node.material.forEach(material => { material.map?.dispose?.(); material.dispose?.() })
      else { node.material?.map?.dispose?.(); node.material?.dispose?.() }
      if (node.element?.remove) node.element.remove()
    })
  }
}

async function toggleFullscreen() {
  const target = fullscreenArea.value
  if (!target) return
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      if (document.exitFullscreen) await document.exitFullscreen()
      else document.webkitExitFullscreen?.()
    } else if (target.requestFullscreen) {
      await target.requestFullscreen()
    } else if (target.webkitRequestFullscreen) {
      target.webkitRequestFullscreen()
    } else {
      ElMessage.warning('当前浏览器不支持全屏模式，请使用新版 Chrome 或 Edge')
    }
  } catch {
    ElMessage.warning('浏览器未允许进入全屏，请再次点击全屏按钮')
  }
}

function handleFullscreenChange() {
  isFullscreen.value = Boolean(document.fullscreenElement || document.webkitFullscreenElement)
  nextTick(() => {
    window.setTimeout(resizeScene, 80)
    window.setTimeout(resizeScene, 320)
  })
}

function openShelfEditor(shelf) {
  editingShelf.value = shelf
  editForm.displayName = shelf.customName || ''
  editForm.shelfNo = shelf.shelfNo == null ? '' : String(shelf.shelfNo)
  editorVisible.value = true
}


function sanitizeShelfNo(value) { editForm.shelfNo = String(value || '').replace(/\D/g, '').slice(0, 2) }

async function submitShelfEdit() {
  if (!editingShelf.value) return
  const nextShelfNo = editForm.shelfNo === '' ? null : Number(editForm.shelfNo)
  if (nextShelfNo !== null && (!Number.isInteger(nextShelfNo) || nextShelfNo < 1 || nextShelfNo > 99)) {
    ElMessage.warning('货架号必须是 1 至 99 的整数')
    return
  }

  const currentShelfNo = editingShelf.value.shelfNo == null ? null : Number(editingShelf.value.shelfNo)
  const changedNumber = nextShelfNo !== currentShelfNo
  let confirmRenumber = false
  if (changedNumber && currentShelfNo !== null && Number(editingShelf.value.partsCount) > 0) {
    try {
      await ElMessageBox.confirm(
        `该货架关联 ${editingShelf.value.partsCount} 条备件。保存后会把这些备件的货架号由 ${displayPositionNumber(currentShelfNo)} 同步改为 ${nextShelfNo == null ? '未编号' : displayPositionNumber(nextShelfNo)}，是否继续？`,
        '确认修改货架号',
        { type: 'warning', confirmButtonText: '确认并同步更新', cancelButtonText: '取消' }
      )
      confirmRenumber = true
    } catch { return }
  }
  editorSubmitting.value = true
  try {
    await updateWarehouseShelf(editingShelf.value.id, { displayName: editForm.displayName, shelfNo: nextShelfNo, confirmRenumber })
    ElMessage.success('货架标牌已更新，实体布局未改变')
    editorVisible.value = false
    await loadLayout()
    const updated = shelves.value.find(item => item.id === editingShelf.value.id)
    if (updated) await selectShelf(updated, true)
  } finally { editorSubmitting.value = false }
}

watch(activeGroup, () => { drawShelves(); drawPartModels() })
watch(selectedLayers, layers => {
  if (!markerRoot) return
  disposeChildren(markerRoot)
  if (!selectedPart.value || !selectedShelf.value) return
  const layer = Number(resolvePartLocation(selectedPart.value).layer)
  if (layers.includes(layer) && partBelongsToShelf(selectedPart.value, selectedShelf.value.shelfNo)) {
    drawPartMarker(selectedShelf.value, selectedPart.value)
  }
}, { deep: true })
watch(displayMode, async mode => {
  await nextTick()
  if (mode === '3d') {
    window.setTimeout(resizeScene, 40)
    if (selectedShelf.value) focusShelf(selectedShelf.value)
  }
})
watch(() => route.query.partId, value => {
  if (sceneActive && route.path==='/warehouse-3d' && shelves.value.length){handledRoutePartId=String(value||'');if(value)locatePartById(value)}
})
async function refreshCachedWarehouse({quiet = false} = {}){
  if(quRoom.value || !sceneActive || loading.value || partsLoading.value || modelsPreparing.value || refreshing.value)return
  const token=++resumeToken,workshop=workshopCode.value,mode=partModelMode.value,layoutToken=layoutRequestToken,modelsToken=partModelsRequestToken
  const current=()=>sceneActive && token===resumeToken && workshop===workshopCode.value && mode===partModelMode.value && layoutToken===layoutRequestToken && modelsToken===partModelsRequestToken
  const options = { silentError: quiet }
  const getRefreshParts = params => getParts(params, options)
  quietRefresh.value=quiet;refreshing.value=true;refreshError.value=''
  try{
    const [result,points,rows]=await Promise.all([
      getWarehouseLayout({workshopCode:workshop},options),getStagingPoints({workshopCode:workshop},options),
      mode==='hidden'?Promise.resolve(null):collectParts(getRefreshParts,{workshopCode:workshop,sort:'codeAsc',...(mode==='low'?{lowStock:1}:mode==='normal'?{stockStatus:'normal'}:{})},current)
    ])
    if(!current())return
    const layoutChanged=JSON.stringify(layout.value)!==JSON.stringify(result.data)||JSON.stringify(stagingPoints.value)!==JSON.stringify(points.data||[])
    const located=rows?.filter(hasFixedShelfLocation)
    const partsChanged=located && JSON.stringify(allLocatedParts.value)!==JSON.stringify(located)
    if(layoutChanged){
      layout.value=result.data;stagingPoints.value=points.data||[]
      if(result.data?.workshops?.length)workshopOptions.value=result.data.workshops.filter(item => !embeddedMini.value || !usesTextPartLocation(item.code))
      shelves.value=(result.data?.shelves||[]).map(item=>applyPhysicalShelfLayout(item,workshop))
      if(selectedShelf.value)selectedShelf.value=shelves.value.find(item=>item.id===selectedShelf.value.id)||null
      drawRoom();drawShelves()
    }
    if(layoutChanged||partsChanged)shelfPartsCache.clear()
    if(partsChanged){
      allLocatedParts.value=located
      if(selectedPart.value){const updated=located.find(part=>String(part._id)===String(selectedPart.value._id));if(updated)selectedPart.value=updated;else clearPart()}
    }
    if((layoutChanged||partsChanged)&&selectedPart.value){
      const shelf=shelves.value.find(item=>partBelongsToShelf(selectedPart.value,item.shelfNo))
      if(shelf){selectedShelf.value=shelf;drawShelves();drawPartMarker(shelf,selectedPart.value)}
      else clearPart()
    }
    if((layoutChanged||partsChanged)&&mode!=='hidden')await drawPartModels()
    if(current() && selectedShelf.value){
      const shelf=selectedShelf.value,requestToken=++shelfPartsRequestToken
      const detailRows=await collectParts(getRefreshParts,{shelf:shelf.shelfNo,workshopCode:workshop,sort:'codeAsc'},()=>current() && requestToken===shelfPartsRequestToken && selectedShelf.value?.id===shelf.id)
      if(detailRows && current()){shelfParts.value=detailRows;shelfPartsCache.set(`${workshop}:${shelf.shelfNo}`,detailRows)}
    }
  }catch{if(current())refreshError.value='最新数据核对失败，当前仍显示上次视图'}
  finally{if(token===resumeToken)refreshing.value=false}
}
function resumeAnimation(){if(!quRoom.value && sceneActive && scene && !animationFrame && !document.hidden)animate()}
useAppPullRefresh(()=>sceneReady.value?refreshCachedWarehouse():loadLayout(),{
 blocked:()=>loading.value||partsLoading.value||modelsPreparing.value||refreshing.value||editorVisible.value||stockDetailVisible.value||qrVisible.value
})
useVisiblePageRefresh(() => refreshCachedWarehouse({quiet:true}), {
  enabled: !appSurface,
  canRefresh: () => !embeddedMini.value && route.path === '/warehouse-3d' && sceneActive && sceneReady.value &&
    !loading.value && !partsLoading.value && !modelsPreparing.value && !refreshing.value &&
    !editorVisible.value && !stockDetailVisible.value && !qrVisible.value && !stagePointers.size && !cameraAnimation,
  intervalMs: 0,
})
onActivated(async()=>{
  sceneActive=true
  if(firstActivation){firstActivation=false;return}
  await nextTick();controls && (controls.enabled=true);resizeObserver?.observe(stage.value);resizeScene();resumeAnimation()
  if(canSwitchStockWorkshop && route.query.workshopCode && route.query.workshopCode!==workshopCode.value){workshopCode.value=String(route.query.workshopCode);await changeWorkshop()}
  else if(!sceneReady.value && !loading.value && !partsLoading.value && !modelsPreparing.value)await loadLayout()
  else await refreshCachedWarehouse()
  if(sceneActive && route.query.partId && String(route.query.partId)!==handledRoutePartId){handledRoutePartId=String(route.query.partId);await locatePartById(route.query.partId)}
})
onDeactivated(()=>{
  sceneActive=false;resumeToken++;refreshing.value=false;cancelAnimationFrame(animationFrame);animationFrame=0;resizeObserver?.disconnect();controls && (controls.enabled=false)
  stagePointers.clear();pointerStart=null;multiPointerGesture=false;cameraAnimation=null
  stockDetailToken++;stockDetailVisible.value=false;editorVisible.value=false;qrVisible.value=false
})
onMounted(async () => {
  document.addEventListener('visibilitychange',resumeAnimation)
  document.addEventListener('fullscreenchange', handleFullscreenChange)
  document.addEventListener('webkitfullscreenchange', handleFullscreenChange)
  const requestToken = layoutRequestToken + 1
  await loadLayout()
  if (requestToken !== layoutRequestToken) return
  if (sceneActive && route.path==='/warehouse-3d' && route.query.partId){handledRoutePartId=String(route.query.partId);await locatePartById(route.query.partId)}
})
onBeforeUnmount(() => {
  shelfPartsCache.clear()
  sceneActive=false;resumeToken++;document.removeEventListener('visibilitychange',resumeAnimation)
  partLocationRequestToken++
  layoutRequestToken++
  stockDetailToken++
  partSearchRequestToken++
  shelfPartsRequestToken++
  partModelDrawToken++
  partModelsRequestToken++
  for(const value of customModelCache.values())value.then(g=>g.dispose()).catch(()=>{})
  customModelCache.clear()
  for(const material of stockMaterialCache.values())material.dispose()
  stockMaterialCache.clear()
  cancelAnimationFrame(animationFrame)
  resizeObserver?.disconnect()
  document.removeEventListener('fullscreenchange', handleFullscreenChange)
  document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
  renderer?.domElement?.removeEventListener('pointerdown', onStagePointerDown)
  renderer?.domElement?.removeEventListener('pointerup', onStageClick)
  renderer?.domElement?.removeEventListener('pointercancel', onStagePointerCancel)
  renderer?.domElement?.removeEventListener('contextmenu', preventStageContextMenu)
  renderer?.domElement?.removeEventListener('auxclick', preventStageAuxClick)
  renderer?.domElement?.removeEventListener('wheel', onStageWheel, { capture: true })
  renderer?.domElement?.removeEventListener('dblclick', resetPerspectiveView)
  controls?.dispose()
  disposeChildren(shelfRoot || new THREE.Group())
  disposeChildren(markerRoot || new THREE.Group())
  disposeChildren(partModelsRoot || new THREE.Group())
  disposeChildren(roomRoot || new THREE.Group())
  renderer?.dispose()
  renderer?.domElement?.remove()
  labelRenderer?.domElement?.remove()
})
</script>
<style>
.three-stage .part-location-card{translate:0 calc(-50% - 36px);text-align:center}
.three-stage .part-location-card.below-target{translate:0 calc(50% + 36px)}
.three-stage .part-location-card button{pointer-events:auto;cursor:pointer;background:#fff;color:#173757;font-weight:600;border:0;border-radius:5px;padding:5px 12px;margin-top:6px}
.three-stage div.part-location-card::after{display:none}
.three-stage .part-location-card::before{content:'';position:absolute;top:100%;left:50%;width:2px;height:26px;background:#fff;box-shadow:0 0 0 1px #153754}
.three-stage .part-location-card span::before{content:'';position:absolute;left:50%;transform:translateX(-50%);width:18px;height:18px;border:3px solid white;box-shadow:0 0 0 2px #076bc1,inset 0 0 0 2px #076bc1;border-radius:50%;top:calc(var(--pin-y, 0px) + 1px)}
.three-stage div.part-location-card span{position:static!important;font-size:11px}
.three-stage .part-location-card{--pin-y:calc(100% + 24px)}
.three-stage .part-location-card.below-target{--pin-y:-49px}
.three-stage .part-location-card.below-target::before{top:auto;bottom:100%}
.three-stage .part-location-card.slot-only span::before{border-style:dashed}
</style>
<style>
.model-stream-status{position:absolute;left:12px;top:12px;z-index:4;padding:8px 12px;border-radius:8px;background:#fffef2;color:#795a22;font-size:12px;box-shadow:0 2px 10px #152b4112}
.stock-model-legend summary{cursor:pointer;pointer-events:auto;list-style:none}
@media(min-width:761px){.stock-model-legend summary{display:none}}
@media(max-width:760px){.stock-model-legend{pointer-events:auto;max-width:calc(100% - 24px);right:8px;bottom:8px;padding:6px 10px}.stock-model-legend:not([open]){display:block}.stock-model-legend[open]{display:flex;flex-wrap:wrap}.stock-model-legend[open] summary{width:100%}.stock-model-legend:not([open]) span{display:none}}
</style>

<style scoped>
.warehouse-page { --wine:#8f1720; --crimson:#c91f2c; --amber:#e3a321; --purple:#7254a6; --teal:#15936b; }
.warehouse-hero { position:relative;overflow:hidden;display:flex;align-items:flex-end;justify-content:space-between;gap:24px;margin-bottom:16px;padding:25px 28px;border-radius:20px;color:#fff;background:linear-gradient(120deg,#77131a 0%,#aa1924 56%,#cf2733 100%);box-shadow:0 18px 40px rgba(113,16,24,.18); }
.warehouse-hero::after { content:"";position:absolute;right:17%;bottom:-95px;width:280px;height:280px;border:54px solid rgba(255,255,255,.055);border-radius:50%; }
.warehouse-hero > * { position:relative;z-index:1; }
.eyebrow { display:block;margin-bottom:7px;color:#ffd2d6;font-size:11px;font-weight:800;letter-spacing:.13em; }
.warehouse-hero h2 { margin:0;font-size:29px;letter-spacing:.02em; }
.warehouse-hero p { margin:8px 0 0;color:rgba(255,255,255,.76);font-size:13px; }
.hero-actions { display:flex;align-items:center;gap:10px; }
.hero-actions :deep(.el-button:not(.el-button--primary)) { color:#475569;border-color:#dcdfe6;background:#fff; }
.control-panel { display:grid;grid-template-columns:minmax(280px,.85fr) minmax(170px,.38fr) minmax(420px,1.35fr);gap:18px;align-items:end;margin-bottom:16px;padding:17px 20px; }
.control-panel label { display:block;margin-bottom:7px;color:#596274;font-size:11px;font-weight:800; }
.group-filter { min-width:0; }
.part-option { min-width:0;display:flex;align-items:center;justify-content:space-between;gap:24px; }
.part-option span,.part-option strong,.part-option small { display:block;min-width:0; }
.part-option strong { overflow:hidden;text-overflow:ellipsis;font-size:12px; }
.part-option small { overflow:hidden;text-overflow:ellipsis;color:#8a93a4;font-size:10px; }
.part-option em { flex:none;color:#a51c26;font-size:11px;font-style:normal;font-weight:700; }
.filter-chips { display:flex;gap:7px;flex-wrap:wrap;overflow:visible; }
.filter-chips button { flex:none;display:inline-flex;align-items:center;gap:6px;padding:8px 11px;border:1px solid #e0e3e8;border-radius:9px;color:#687386;background:#fff;cursor:pointer;font-size:11px; }
.filter-chips button i { width:8px;height:8px;flex:none;border-radius:3px;background:var(--filter-color);box-shadow:0 0 0 2px color-mix(in srgb,var(--filter-color) 16%,transparent); }
.filter-chips button.active { color:#fff;border-color:var(--crimson);background:var(--crimson); }
.filter-chips button.has-color.active { border-color:var(--filter-color);background:var(--filter-color); }
.filter-chips button.has-color.active i { background:#fff;box-shadow:none; }
.warehouse-workspace { display:grid;grid-template-columns:minmax(0,1fr) clamp(320px,21vw,370px);gap:14px;align-items:stretch;transition:grid-template-columns .24s ease; }
.warehouse-workspace.is-panel-collapsed { grid-template-columns:minmax(0,1fr); }
.model-card { min-width:0;display:flex;flex-direction:column;overflow:hidden; }
.model-toolbar { min-height:61px;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:9px 18px;border-bottom:1px solid #e6e8ec; }
.model-title { min-width:150px; }.model-title strong,.model-title span { display:block; }.model-title strong { font-size:14px; }.model-title span { margin-top:4px;color:#8b94a3;font-size:10px; }
.model-actions { flex:none;display:flex;align-items:center;gap:9px; }
.fullscreen-locator { width:min(390px,34vw);margin-left:auto; }
.fullscreen-button { white-space:nowrap; }
.three-stage { position:relative;height:680px;overflow:hidden;background:radial-gradient(circle at 50% 20%,#fff 0%,#eff1f3 70%); }
.three-stage :deep(canvas),.three-stage :deep(.label-layer) { position:absolute;inset:0;width:100%!important;height:100%!important; }
.three-stage :deep(canvas) { cursor:grab;touch-action:none; }.three-stage :deep(canvas:active) { cursor:grabbing; }
.three-stage :deep(.label-layer) { pointer-events:none; }
.three-stage :deep(.part-location-card) { position:relative;min-width:142px;padding:9px 11px;border:1px solid rgba(255,255,255,.86);border-radius:10px;color:#fff;background:#173757;box-shadow:0 9px 24px rgba(17,40,65,.32);white-space:nowrap; }
.three-stage :deep(.part-location-card::after) { content:"";position:absolute;left:50%;bottom:-7px;width:13px;height:13px;border-right:1px solid rgba(255,255,255,.72);border-bottom:1px solid rgba(255,255,255,.72);background:#173757;transform:translateX(-50%) rotate(45deg); }
.three-stage :deep(.part-location-card span),.three-stage :deep(.part-location-card strong),.three-stage :deep(.part-location-card small) { position:relative;z-index:1;display:block; }
.three-stage :deep(.part-location-card span) { color:#ffe29a;font-size:9px;font-weight:900;letter-spacing:.08em; }
.three-stage :deep(.part-location-card strong) { max-width:210px;margin-top:3px;overflow:hidden;text-overflow:ellipsis;font-size:12px; }
.three-stage :deep(.part-location-card small) { margin-top:4px;color:#daeafe;font-size:10px;font-weight:800; }
.three-stage :deep(.east-label-3d) { min-width:34px;padding:5px 10px;border:2px solid #fff;border-radius:999px;color:#fff;background:#c91f2c;box-shadow:0 5px 14px rgba(143,23,32,.3);font-size:13px;font-weight:900;text-align:center; }
.stock-model-legend{position:absolute;right:16px;bottom:14px;z-index:2;display:flex;gap:10px;padding:7px 10px;border:1px solid rgba(255,255,255,.7);border-radius:8px;color:#566174;background:rgba(255,255,255,.86);font-size:10px;pointer-events:none}.stock-model-legend span{display:flex;align-items:center;gap:4px}.stock-model-legend i{width:8px;height:8px;border-radius:50%;box-shadow:0 0 0 2px #fff}.stock-model-legend i.normal{background:#19a974}.stock-model-legend i.low{background:#d9222f}
.stage-loading,.stage-error { position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:10px;color:#6b7280;background:#f4f5f7; }
.three-stage.is-loading :deep(canvas),.three-stage.is-loading :deep(.label-layer){visibility:hidden}
.stage-loading .el-icon,.stage-error .el-icon { color:var(--crimson);font-size:28px; }.stage-error strong { color:#273244; }.stage-error span { font-size:12px; }
.shelf-panel { min-width:0;height:742px;display:flex;flex-direction:column;overflow:hidden; }
.shelf-panel > header { flex:none;height:61px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 16px;border-bottom:1px solid #e6e8ec; }
.shelf-panel > header > div:first-child span,.shelf-panel > header > div:first-child strong { display:block; }.shelf-panel > header > div:first-child span { color:#8a93a4;font-size:10px; }.shelf-panel > header > div:first-child strong { margin-top:2px;font-size:14px; }
.panel-head-actions { flex:none;display:flex;align-items:center; }
.panel-tabs { flex:none;display:grid;grid-template-columns:1fr 1fr;gap:5px;margin:10px 12px 0;padding:4px;border-radius:10px;background:#f2f4f7; }
.panel-tabs button { min-height:34px;border:0;border-radius:8px;color:#6b7483;background:transparent;cursor:pointer;font-size:11px;font-weight:700; }
.panel-tabs button.active { color:#8f1720;background:#fff;box-shadow:0 2px 8px rgba(23,32,51,.08); }
.panel-tabs b { display:inline-grid;min-width:18px;height:18px;place-items:center;margin-left:3px;border-radius:9px;color:inherit;background:#f4e6e7;font-size:9px; }
.located-part { flex:none;display:grid;grid-template-columns:34px minmax(0,1fr);gap:10px;margin:12px 12px 0;padding:14px;border:1px solid #d5e2ef;border-left:3px solid #173757;border-radius:12px;background:#fff; }
.located-icon { width:34px;height:34px;display:grid;place-items:center;border-radius:10px;color:#275780;background:#eef4fa;font-size:18px; }
.located-identity{min-width:0}.located-identity>strong{display:block;color:#182f2a;font-size:13px;line-height:1.55;overflow-wrap:anywhere;white-space:normal}
.located-code{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px;margin-top:5px}.located-code>span{color:#82948d;font-size:10px}.located-code code{color:#526b62;font-size:12px;overflow-wrap:anywhere}
.located-spec{grid-column:1/-1;margin:0;color:#657b72;font-size:12px;line-height:1.5;overflow-wrap:anywhere}.located-spec>span{margin-right:8px;color:#8a9993;font-size:11px}
.located-location{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:0;margin:3px 0 0;padding:10px 0;border-radius:9px;background:#eef4fa;text-align:center}
.located-location>div+div{border-left:1px solid #d5e2ef}.located-location dt{color:#526b84;font-size:10px}.located-location dd{margin:4px 0 0;color:#173757;font-size:15px;font-weight:750}
.located-qr{grid-column:1/-1;display:flex;align-items:center;justify-content:center;gap:6px;min-height:34px;padding:6px 12px;border:1px solid #d5e2ef;border-radius:8px;color:#275780;background:#fff;font-size:12px;font-weight:600;cursor:pointer}.located-qr:hover{background:#eef4fa;border-color:#8aabc9}.located-qr:focus-visible{outline:2px solid #275780;outline-offset:2px}
.selected-shelf-card { flex:none;margin:12px 12px 0;padding:13px;border:1px solid #efd7d9;border-radius:13px;background:#fff8f8; }
.shelf-card-top { display:flex;align-items:flex-start;justify-content:space-between;gap:12px; }.shelf-card-top > div { min-width:0; }.shelf-card-top > div span,.shelf-card-top > div strong { display:block; }.shelf-card-top > div span { color:#a27478;font-size:9px; }.shelf-card-top > div strong { margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:15px; }
.shelf-kind-badge { flex:none;min-width:72px;display:inline-flex!important;align-items:center;justify-content:center;padding:6px 10px;border:1px solid #ded6ee;border-radius:8px;color:#68499a!important;background:#f7f4fc;font-size:10px!important;font-weight:700;line-height:1;white-space:nowrap;word-break:keep-all; }
.shelf-kind-badge.is-vendor { border-color:#b9ccf8;color:#1d4ed8!important;background:#eff5ff; }.shelf-kind-badge.is-unnamed { border-color:#d6dbe2;color:#66717f!important;background:#f5f6f8; }
.selected-shelf-card dl { display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0 0; }.selected-shelf-card dl div { padding:8px;border-radius:8px;background:#fff; }.selected-shelf-card dt { color:#8d95a2;font-size:9px; }.selected-shelf-card dd { margin:4px 0 0;font-size:10px;font-weight:800; }.selected-shelf-card dd.danger { color:var(--crimson); }
.shelf-list { flex:1;min-height:0;overflow-y:auto;padding:10px; }
.shelf-list button { width:100%;display:grid;grid-template-columns:38px minmax(0,1fr) 16px;gap:9px;align-items:center;padding:9px;border:0;border-bottom:1px solid #edf0f3;color:#303949;background:transparent;cursor:pointer;text-align:left; }.shelf-list button:hover { background:#faf5f5; }.shelf-list button.active { border-radius:9px;color:#8f1720;background:#fff0f1; }.shelf-list button.unnamed { color:#626d7c; }
.shelf-number { width:38px;height:32px;display:grid;place-items:center;border-radius:8px;color:#fff;background:#9b1b24;font-size:11px;font-weight:900; }.unnamed .shelf-number { background:#7c8797; }.active .shelf-number { background:#d29a20; }
.shelf-copy { min-width:0; }.shelf-copy strong,.shelf-copy small { display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap; }.shelf-copy strong { font-size:11px; }.shelf-copy small { margin-top:3px;color:#929aa7;font-size:9px; }
.shelf-parts { flex:1;min-height:0;display:flex;flex-direction:column;border-top:1px solid #e7e9ed; }.shelf-parts.is-expanded { margin-top:10px; }.parts-heading { flex:none;display:flex;justify-content:space-between;padding:12px 15px;color:#4d5768;font-size:12px; }.parts-heading span { color:#929aa7; }.parts-scroll { flex:1;min-height:180px;overflow-y:auto;padding:0 10px 12px; }.parts-scroll button { width:100%;min-height:58px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 10px;border:0;border-bottom:1px solid #e9edf2;border-radius:8px;background:#fff;cursor:pointer;text-align:left; }.parts-scroll button:hover { background:#f5f8fb; }.parts-scroll button.active { color:#0f6f54;background:#eefaf6;box-shadow:inset 3px 0 #18a578; }.parts-scroll span { min-width:0; }.parts-scroll strong,.parts-scroll small { display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap; }.parts-scroll strong { font-size:12px; }.parts-scroll small { margin-top:4px;color:#8490a1;font-size:10px; }.parts-scroll em { flex:none;color:#9e1d27;font-size:11px;font-style:normal;font-weight:800; }
.code-guide { display:grid;grid-template-columns:240px 1fr;gap:25px;align-items:center;margin-top:16px;padding:18px 22px; }
.code-guide > div { display:flex;align-items:center;gap:16px; }.guide-title { display:inline-flex;align-items:center;gap:4px;color:#687386;font-size:11px;font-weight:800; }.code-guide strong { display:flex;gap:3px; }.code-guide i { min-width:30px;padding:7px 8px;border-radius:7px;color:#5f4302;background:#ffe58c;font-size:14px;font-style:normal;text-align:center; }.code-guide i:nth-child(2),.code-guide i:nth-child(4) { color:#075f43;background:#99e8c9; }
.code-guide ol { display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:0;padding:0;list-style:none; }.code-guide li { padding-left:12px;border-left:2px solid #e1e4e9; }.code-guide b,.code-guide span { display:block; }.code-guide b { font-size:11px; }.code-guide li span { margin-top:3px;color:#8992a1;font-size:9px; }
.editor-preview { display:flex;align-items:center;gap:13px;margin-bottom:18px;padding:14px;border-radius:13px;background:#f7f8fa; }.preview-number { width:52px;height:45px;display:grid;place-items:center;border-radius:10px;color:#fff;background:var(--crimson);font-size:13px;font-weight:900; }.editor-preview strong,.editor-preview small { display:block; }.editor-preview strong { font-size:14px; }.editor-preview small { margin-top:4px;color:#8b94a2;font-size:10px; }.editor-tip { margin:7px 0 0;color:#8a93a4;font-size:10px;line-height:1.6; }
.dim-row { display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px }
.dim-row label { font-size:13px;color:#475467;white-space:nowrap }
.fixed-levels { color:#0f7556;font-size:13px;line-height:1.5;text-align:right; }
.three-stage :deep(.entrance-label-3d) { padding:5px 11px;border:1px solid #84d9bd;border-radius:999px;color:#087250;background:rgba(240,253,248,.95);box-shadow:0 5px 14px rgba(8,114,80,.16);font-size:12px;font-weight:800;white-space:nowrap;pointer-events:none; }
.warehouse-workspace:fullscreen { width:100vw;height:100vh;display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:12px;padding:12px;background:#eef0f3; }
.warehouse-workspace:fullscreen.is-panel-collapsed { grid-template-columns:minmax(0,1fr); }
.warehouse-workspace:fullscreen .model-card,.warehouse-workspace:fullscreen .shelf-panel { height:calc(100vh - 24px);border-radius:14px;background:#fff; }
.warehouse-workspace:fullscreen .three-stage { flex:1;height:auto;min-height:0; }
.warehouse-workspace:fullscreen .model-toolbar { min-height:68px; }
.warehouse-workspace:fullscreen .shelf-panel { min-width:0; }
@media (max-width:1280px) { .control-panel { grid-template-columns:1fr 1fr; }.warehouse-workspace { grid-template-columns:minmax(0,1fr) 310px; }.three-stage { height:610px; }.shelf-panel { height:672px; } }
@media (max-width:980px) { .warehouse-workspace { grid-template-columns:1fr; }.three-stage { height:560px; }.shelf-panel { height:auto;max-height:720px; }.shelf-list { max-height:280px; }.code-guide { grid-template-columns:1fr; }.warehouse-workspace:fullscreen { grid-template-columns:minmax(0,1fr) 300px; }.fullscreen-locator { width:240px; }.warehouse-workspace:fullscreen .shelf-panel { height:calc(100vh - 24px);max-height:none; } }
@media (max-width:680px) { .warehouse-hero { align-items:stretch;flex-direction:column;padding:21px; }.warehouse-hero h2 { font-size:24px; }.hero-actions { justify-content:space-between; }.control-panel { grid-template-columns:1fr;padding:14px; }.three-stage { height:440px; }.warehouse-workspace { gap:12px; }.code-guide { padding:15px; }.code-guide > div { align-items:flex-start;flex-direction:column; }.code-guide ol { grid-template-columns:1fr 1fr; }.location-path { overflow-x:auto;justify-content:flex-start; } }
.warehouse-hero{padding:20px 24px}.warehouse-hero h2{font-size:26px}.two-stage{position:relative;height:680px;overflow:hidden;border:12px solid #dfe3e8;background:linear-gradient(#f8fafc,#f1f4f7);box-shadow:inset 0 0 0 2px #fff}.two-stage::before{content:"";position:absolute;inset:0;background-image:linear-gradient(#d9dee633 1px,transparent 1px),linear-gradient(90deg,#d9dee633 1px,transparent 1px);background-size:28px 28px}.plan-shelf{position:absolute;z-index:2;min-width:76px;display:flex;align-items:center;justify-content:center;gap:5px;padding:6px 9px;border:2px solid color-mix(in srgb,var(--plan-color) 78%,#172033);border-radius:7px;color:#fff;background:var(--plan-color);box-shadow:0 5px 12px #17203322;cursor:pointer;white-space:nowrap}.plan-shelf:hover,.plan-shelf.active{z-index:4;outline:4px solid #f7bd3c66;filter:brightness(1.08)}.plan-shelf.unnamed{background:#718096}.plan-shelf strong{overflow:hidden;text-overflow:ellipsis;font-size:12px}.plan-shelf small{font-size:12px;opacity:.82}.entrance-2d{position:absolute;z-index:5;display:flex;align-items:center;gap:4px;padding:8px 12px;border-radius:999px;color:#fff;background:#13966c;box-shadow:0 4px 12px rgba(19,150,108,.22);font-size:12px;font-weight:800;white-space:nowrap;transform-origin:center}.floor-label{position:absolute;left:12px;top:8px;z-index:1;color:#7c8795;font-size:12px;font-weight:800}.east-label{position:absolute;right:12px;top:8px;z-index:1;color:#b21f2a;font-size:13px;font-weight:900}.plan-help{position:absolute;left:14px;bottom:12px;z-index:5;padding:7px 10px;border-radius:8px;color:#667085;background:#ffffffdd;font-size:12px}.layer-map{flex:none;margin:10px 12px 0;padding:10px;border:1px solid #e3e7ed;border-radius:12px;background:#f8fafc}.layer-map-title{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}.layer-map-title strong{font-size:12px}.layer-map-title button{border:0;color:#1677ff;background:transparent;cursor:pointer;font-size:12px}.layer-map>button{width:100%;display:grid;grid-template-columns:42px 1fr 45px;gap:8px;align-items:center;margin-top:5px;padding:7px 8px;border:1px solid transparent;border-radius:8px;color:#566174;background:#fff;cursor:pointer;text-align:left}.layer-map>button i{height:5px;border-radius:4px;background:#d8dde5}.layer-map>button.active,.layer-map>button.located{color:#0f7556;border-color:#a9dfd0;background:#eefaf6}.layer-map>button.active i,.layer-map>button.located i{background:#17a378}.layer-map>button strong{text-align:right}.qr-button{grid-column:1/-1;display:flex;align-items:center;justify-content:center;gap:5px;margin-top:5px;padding:7px;border:1px dashed #8ccfba;border-radius:8px;color:#0f7556;background:#fff;cursor:pointer;font-size:12px;font-weight:700}.qr-card{display:flex;align-items:center;gap:18px}.qr-card img{width:180px;height:180px;border:1px solid #e3e7ed;border-radius:12px}.qr-card strong,.qr-card span,.qr-card small{display:block}.qr-card span{margin-top:7px;color:#0f7556}.qr-card small{margin-top:8px;color:#758095;line-height:1.7}.warehouse-workspace:fullscreen .two-stage{flex:1;height:auto;min-height:0}@media(max-width:1280px){.two-stage{height:610px}}@media(max-width:980px){.two-stage{height:560px}}@media(max-width:680px){.two-stage{height:440px}.plan-shelf small{display:none}.qr-card{align-items:flex-start;flex-direction:column}.qr-card img{align-self:center}}
.entrance-2d .el-icon{transform:rotate(var(--entrance-arrow,0deg))}
.plan-staging{position:absolute;transform:translate(-50%,-50%);z-index:4;display:flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:50%;background:#fef3c7;border:2px solid #f59e0b;color:#92400e;font-size:10px;font-weight:600;text-align:center;box-shadow:0 2px 8px rgba(245,158,11,.3)}
.plan-staging span{line-height:1.1;display:block}
.layer-map-title>div{display:flex;align-items:baseline;gap:7px}.layer-map-title>div small{color:#8791a1;font-size:10px}.layer-map-title>button.active{padding:4px 8px;border-radius:6px;color:#0f7556;background:#e9f8f3}.layer-map>button span b,.layer-map>button span small{display:block}.layer-map>button span b{font-size:12px}.layer-map>button span small{min-height:12px;margin-top:1px;color:#98a1af;font-size:9px}.layer-map>button.located:not(.active){border-color:#f0b62e;box-shadow:inset 3px 0 #f0b62e}.layer-map>button.located:not(.active) i{background:#f0b62e}
.shelf-editor-form{display:grid;gap:14px}.editor-preview{position:relative;margin-bottom:14px}.editor-status{margin-left:auto;padding:5px 9px;border-radius:999px;color:#0d7558;background:#e8f7f2;font-size:10px;font-weight:800}.editor-section{padding:15px;border:1px solid #e5e8ed;border-radius:12px;background:#fff}.editor-section>header{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:14px}.editor-section>header strong{font-size:13px}.editor-section>header span{color:#8a93a3;font-size:10px}.editor-basic-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(150px,.7fr);gap:14px}.editor-basic-grid :deep(.el-form-item){margin-bottom:0}.dimension-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.dimension-grid label{display:grid;gap:7px;color:#687386;font-size:11px}.dimension-grid :deep(.el-input-number){width:100%}.danger-zone{display:flex;align-items:center;justify-content:space-between;gap:16px;border-color:#f6d0d3;background:#fffafa}.danger-zone>div strong,.danger-zone>div span{display:block}.danger-zone>div strong{color:#a61c26;font-size:12px}.danger-zone>div span{margin-top:4px;color:#8d6b6e;font-size:10px}.shelf-editor-form .editor-tip{margin:11px 0 0}
.layer-map{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:8px;padding:9px}
.layer-map-title{grid-column:1/-1;margin-bottom:1px}
.layer-map>button{min-width:0;display:grid;grid-template-columns:1fr;gap:3px;margin-top:0;padding:7px 5px;text-align:center}
.layer-map>button span,.layer-map>button span b,.layer-map>button span small{display:block}
.layer-map>button span small{min-height:14px;color:#8a93a4;font-size:9px}
.layer-map>button strong{text-align:center}
@media(max-width:680px){.editor-basic-grid,.dimension-grid{grid-template-columns:1fr}.editor-section>header{align-items:flex-start;flex-direction:column}.danger-zone{align-items:flex-start;flex-direction:column}}
:global(.warehouse-part-options .el-select-dropdown__item){height:auto;min-height:60px;line-height:20px;padding:9px 16px}.part-option{display:grid;grid-template-columns:minmax(0,1fr) minmax(80px,32%);gap:12px;line-height:20px}.part-option strong,.part-option small{white-space:nowrap}.part-option em{white-space:normal;overflow-wrap:anywhere;text-align:right;line-height:18px}.model-load-hint{grid-column:1/-1;font-size:12px!important;white-space:normal!important;line-height:1.5;color:#63736d}
@media(min-width:761px) and (max-width:1100px){.control-panel{grid-template-columns:minmax(0,1fr) 200px}.control-panel>div:last-child{grid-column:1/-1}}

.model-toolbar{flex-wrap:wrap}
.model-title{flex:1 1 250px;min-width:0}
.model-actions{flex:0 1 auto;flex-wrap:wrap;justify-content:flex-end;max-width:100%}
.model-actions>.el-button{margin-left:0}
.view-mode-tools{display:flex;align-items:center;gap:8px;flex:none}
.view-mode-tools .el-button-group{display:flex;white-space:nowrap}
@media(max-width:760px){
.model-actions .view-mode-tools{grid-column:1/-1;justify-content:space-between}
.model-actions .view-mode-tools .el-button-group{flex:1}
.model-actions .view-mode-tools .el-button-group .el-button{flex:1}
}
.stage-loading small{font-size:12px;color:#667085}.model-load-warning{position:absolute;top:12px;left:12px;right:12px;z-index:4;display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 12px;border:1px solid #f1d298;background:#fff8e8;border-radius:8px;font-size:12px;color:#795919}
</style>

<style scoped>
.model-title .touch-scene-help,.touch-reset-button{display:none}
@media(max-width:980px){
  .model-toolbar{flex-wrap:wrap;gap:12px;padding:14px}
  .model-actions{flex-wrap:wrap;gap:8px;max-width:100%}
  .model-actions .el-button{margin-left:0}
  .hero-actions{flex-wrap:wrap}
  .hero-actions .el-button{margin-left:0}
}
@media(max-width:680px){
  .warehouse-hero{padding:18px;gap:16px}
  .warehouse-hero h2{font-size:23px}
  .hero-actions{justify-content:flex-start}
  .model-title{width:100%}
  .model-title span{font-size:12px;line-height:1.6}
  .model-actions{width:100%;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
  .model-actions>.el-dropdown,.model-actions>.el-button,.model-actions>.el-dropdown .el-button{width:100%;min-width:0}
  .model-actions .el-button{min-height:38px;padding:8px}
  .model-actions .fullscreen-button{grid-column:1/-1}
  .model-title .desktop-scene-help{display:none}
  .model-title .touch-scene-help{display:block}
  .touch-reset-button{display:inline-flex}
  .three-stage{height:420px}
  .warehouse-workspace:fullscreen{display:flex;flex-direction:column;overflow:auto;padding:8px}
  .warehouse-workspace:fullscreen .model-card{flex:1 0 min(720px,100dvh)}
  .warehouse-workspace:fullscreen .shelf-panel{flex:none;height:auto;max-height:65dvh}
  .fullscreen-locator{width:100%;margin:0}
  .code-display{flex-wrap:wrap}
}
@media(pointer:coarse){.model-title .desktop-scene-help{display:none}.model-title .touch-scene-help{display:block}.touch-reset-button{display:inline-flex}}
.warehouse-hero{padding:0;margin-bottom:10px;background:transparent;box-shadow:none;color:#475569;justify-content:flex-end;border-radius:0}.warehouse-hero::after{display:none}.warehouse-hero>div:first-child{display:none}.warehouse-hero .el-button{background:#fff;border-color:#dcdfe6;color:#475569}.warehouse-hero .el-button--primary{background:#c6000b;color:#fff}.control-panel{padding:12px;gap:12px;grid-template-columns:minmax(260px,.65fr) minmax(160px,.3fr) minmax(460px,1.25fr);align-items:start}.warehouse-workspace:not(:fullscreen) .three-stage,.warehouse-workspace:not(:fullscreen) .two-stage{height:clamp(330px,calc(100vh - 350px),680px)}@media(max-width:760px){.control-panel{grid-template-columns:1fr}.warehouse-hero{flex-direction:row}.warehouse-workspace:not(:fullscreen) .three-stage{height:420px}}
.stage-loading small{font-size:12px;color:#667085}.model-load-warning{position:absolute;top:12px;left:12px;right:12px;z-index:4;display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 12px;border:1px solid #f1d298;background:#fff8e8;border-radius:8px;font-size:12px;color:#795919}
</style>

<style scoped>
.model-title-heading{display:flex;align-items:center;gap:8px}
:global(#app .model-title-heading .refresh-layout-button){width:auto;min-width:60px;height:32px;min-height:32px;padding:0 8px;margin-left:0;font-size:12px;border-radius:6px}
@media(max-width:760px){
  .model-title-heading{justify-content:space-between;width:100%}
  :global(#app .model-title-heading .refresh-layout-button){height:36px;min-height:36px}
  .model-actions .view-mode-tools{display:block}
  .model-actions .view-mode-tools .el-button-group::before,.model-actions .view-mode-tools .el-button-group::after{display:none;content:none}
  .model-actions .view-mode-tools .el-button-group{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;width:100%}
  .model-actions .el-button{height:40px;min-height:40px}
  .model-actions .view-mode-tools .el-button-group .el-button{width:100%;margin:0;border-radius:8px!important}
  .model-actions .view-mode-tools .el-button-group .el-button:not(:first-child){border-left-color:var(--el-border-color)}
}
.stage-loading small{font-size:12px;color:#667085}.model-load-warning{position:absolute;top:12px;left:12px;right:12px;z-index:4;display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 12px;border:1px solid #f1d298;background:#fff8e8;border-radius:8px;font-size:12px;color:#795919}
</style>

<style scoped>
.warehouse-page .plan-help{position:static;margin:10px 12px;line-height:1.6;background:#f4f6f9;overflow-wrap:anywhere}.entrance-2d,.floor-label,.east-label{pointer-events:none}
.stage-loading small{font-size:12px;color:#667085}.model-load-warning{position:absolute;top:12px;left:12px;right:12px;z-index:4;display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 12px;border:1px solid #f1d298;background:#fff8e8;border-radius:8px;font-size:12px;color:#795919}
</style>

<style scoped>
.model-toolbar{display:flex;flex-direction:column;align-items:stretch;gap:12px}.model-actions{display:flex;align-items:center;gap:8px;width:100%;flex-wrap:wrap;padding-top:10px;border-top:1px solid #e5eaf0}.scene-view-menu{margin-left:auto}.model-actions .el-button{margin-left:0;min-height:36px}.stock-detail-panel{padding:16px}.stock-detail-panel>header{display:flex;align-items:center;justify-content:space-between}.stock-detail-panel h3{margin:12px 0 6px;font-size:16px;line-height:1.5}.stock-detail-panel>code{font-size:16px;color:#475569}.stock-detail-panel :deep(.visual-grid){gap:8px}.stock-detail-panel :deep(.visual-grid section){padding:8px}.stock-detail-panel :deep(.visual-grid h3){font-size:12px}.stock-detail-panel :deep(.visual-grid h3 small){display:none}.stock-detail-panel :deep(.model-preview),.stock-detail-panel :deep(.part-photo),.stock-detail-panel :deep(.visual-empty){height:160px!important}.stock-detail-fields{margin:16px 0}.stock-detail-fields>div{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #edf0f4;font-size:13px}.stock-detail-fields dt{color:#64748b}.stock-detail-fields dd{margin:0;text-align:right}.stock-slot-choices{display:grid;gap:6px;margin:14px 0}.stock-slot-choices>button{padding:8px;border:1px solid #e3e8ef;border-radius:6px;background:white;text-align:left;cursor:pointer}.stock-slot-choices>button.active{border-color:#be203b;background:#fff2f5}@media(max-width:760px){.scene-view-menu{margin-left:0}.model-actions{gap:6px}}
.stage-loading small{font-size:12px;color:#667085}.model-load-warning{position:absolute;top:12px;left:12px;right:12px;z-index:4;display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 12px;border:1px solid #f1d298;background:#fff8e8;border-radius:8px;font-size:12px;color:#795919}
</style>

<style scoped>
.model-toolbar .model-title{flex:none}.stock-detail-panel :deep(.model-preview){min-height:160px}
.stage-loading small{font-size:12px;color:#667085}.model-load-warning{position:absolute;top:12px;left:12px;right:12px;z-index:4;display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 12px;border:1px solid #f1d298;background:#fff8e8;border-radius:8px;font-size:12px;color:#795919}
</style>

<style scoped>
.shelf-panel.is-stock-detail{align-self:stretch;display:flex;flex-direction:column}.shelf-panel.is-stock-detail .stock-detail-panel{flex:1;display:flex;flex-direction:column;min-height:0}.stock-detail-fields{overflow-wrap:anywhere}
.stage-loading small{font-size:12px;color:#667085}.model-load-warning{position:absolute;top:12px;left:12px;right:12px;z-index:4;display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 12px;border:1px solid #f1d298;background:#fff8e8;border-radius:8px;font-size:12px;color:#795919}
</style>

<style scoped>
.warehouse-workspace{grid-template-columns:minmax(0,1fr) clamp(360px,24vw,430px)}.shelf-panel.is-stock-detail{height:auto;max-height:none;align-self:stretch}.stock-detail-panel{padding:20px}.stock-detail-panel>header{padding-bottom:14px;border-bottom:1px solid #e7edf3}.stock-detail-panel>header strong{font-size:18px;color:#20364e}.stock-detail-panel>h3{font-size:19px;line-height:1.5;margin:18px 0 12px}.stock-identity-line{display:flex;align-items:center;justify-content:space-between;gap:10px}.stock-identity-line code{font-size:16px;color:#50637b;background:#f2f5f9;border-radius:5px;padding:5px 8px}.stock-detail-panel :deep(.bound-model){font-size:12px;margin:0 0 12px}.stock-detail-panel :deep(.visual-grid section){padding:10px;background:#f8fafc;border-color:#e5ebf2}.stock-detail-panel :deep(.visual-grid h3){font-size:13px;margin:0 0 10px}.stock-detail-fields>div{padding:12px 0;font-size:14px}.stock-detail-fields dd{font-weight:500;color:#20364e}.stock-detail-fields dt{flex:none}.stock-detail-panel :deep(.compact-model-note){font-size:11px;color:#8793a4;line-height:1.5;margin:10px 0 0}@media(max-width:980px){.warehouse-workspace{grid-template-columns:1fr}.shelf-panel.is-stock-detail{height:auto}}
.stage-loading small{font-size:12px;color:#667085}.model-load-warning{position:absolute;top:12px;left:12px;right:12px;z-index:4;display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 12px;border:1px solid #f1d298;background:#fff8e8;border-radius:8px;font-size:12px;color:#795919}
</style>

<style scoped>
.mobile-filter-toggle,.mobile-scene-menu,.mode-short-label{display:none}
@media(max-width:760px){
  .warehouse-page .control-panel{padding:12px;gap:10px;grid-template-columns:minmax(0,1fr)}
  .warehouse-page .control-panel .locator-field>label{display:none}
  .warehouse-page .mobile-filter-toggle{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:36px;padding:0;border:0;background:transparent;color:#5d6b80;font:inherit;font-size:12px;text-align:left;cursor:pointer}
  .mobile-filter-toggle>span{flex:none;color:#be203b;font-weight:600}
  .control-panel:not(.mobile-filters-open)>.workshop-field,.control-panel:not(.mobile-filters-open)>.group-filter{display:none}
  .warehouse-page .model-toolbar{padding:12px;gap:8px}
  .warehouse-page .model-title-heading strong{font-size:15px}
  .warehouse-page .model-title .touch-scene-help{font-size:11px;line-height:1.5;margin-top:4px}
  .warehouse-page .model-actions{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px;justify-content:stretch;padding-top:8px}
  .warehouse-page .model-actions .desktop-scene-control{display:none!important}
  .warehouse-page .model-actions .view-mode-tools{grid-column:auto;min-width:0}
  .warehouse-page .model-actions .view-mode-tools .el-button-group{gap:0}
  .warehouse-page .model-actions .view-mode-tools .el-button{font-size:12px;border-radius:0!important;padding:6px 8px}
  .warehouse-page .model-actions .view-mode-tools .el-button:first-child{border-radius:7px 0 0 7px!important}
  .warehouse-page .model-actions .view-mode-tools .el-button:last-child{border-radius:0 7px 7px 0!important}
  .warehouse-page .model-actions>.fullscreen-button,.warehouse-page .model-actions>.mobile-scene-menu{grid-column:auto;width:auto}
  .warehouse-page .model-actions .el-button{height:38px;min-height:38px;font-size:12px;padding:6px 10px}
  .warehouse-page .model-actions>.mobile-scene-menu{display:inline-flex}
  .warehouse-page .model-actions>.mobile-scene-menu .el-button{width:auto;gap:3px}
  .warehouse-page .warehouse-workspace:not(:fullscreen) .three-stage,.warehouse-page .warehouse-workspace:not(:fullscreen) .two-stage{height:clamp(300px,52dvh,480px)}
}
@media(max-width:360px){
  .mode-full-label{display:none}.mode-short-label{display:inline}
  .warehouse-page .model-actions .view-mode-tools .el-button{padding:6px 4px}
}
.stage-loading small{font-size:12px;color:#667085}.model-load-warning{position:absolute;top:12px;left:12px;right:12px;z-index:4;display:flex;align-items:center;justify-content:center;gap:8px;padding:8px 12px;border:1px solid #f1d298;background:#fff8e8;border-radius:8px;font-size:12px;color:#795919}
</style>

<style scoped>
.stock-detail-actions {
  display:grid;
  grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr));
  gap:8px;
  margin-top:auto;
  padding-top:4px;
}
.stock-detail-actions :deep(.el-button) {
  width:100%;
  min-width:0;
  min-height:42px;
  margin:0;
  border-radius:8px;
}
.stock-detail-actions :deep(a.el-button) { text-decoration:none; }
.stock-detail-actions :deep(a.el-button .el-icon) { margin-inline-end:6px; }
.stock-detail-actions :deep(.el-button:focus-visible) {
  outline:2px solid var(--primary,#be203b);
  outline-offset:2px;
}
.stock-model-legend{flex-wrap:wrap;max-width:calc(100% - 48px)}.stock-model-legend i.unconfigured{background:#7f8da2}
.refresh-status{position:absolute;top:12px;left:12px;z-index:6;max-width:calc(100% - 48px);padding:8px 12px;border:1px solid #bfd4dc;border-radius:8px;background:#fffffff0;color:#526779;font-size:12px}
</style>
