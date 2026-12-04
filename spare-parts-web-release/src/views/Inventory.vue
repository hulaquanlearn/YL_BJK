<template>
  <div class="inventory-page">
    <section class="phone-inventory-filters">
      <div class="phone-inventory-search"><el-input v-model="query.searchKeyword" clearable :placeholder="queryUsesArea ? '编码、名称、规格或库位' : '编码、名称或存放位置'" aria-label="搜索库存备件" @keyup.enter="search" @clear="search"><template #prefix><el-icon><Search /></el-icon></template></el-input><el-button type="primary" :loading="loading" @click="search">查询</el-button></div>
      <details><summary><el-icon><Filter /></el-icon><span class="inventory-scope-label">筛选与排序 · {{workshopName(query.workshopCode)}}</span><el-icon><ArrowDown /></el-icon></summary><div class="phone-inventory-filter-grid">
        <el-select v-model="query.workshopCode" v-if="canSwitchStockWorkshop" placeholder="选择车间" aria-label="查询车间范围" @change="workshopChanged"><el-option v-for="item in workshops" :key="item.code" :label="item.name" :value="item.code"/></el-select>
        <el-select v-if="queryUsesArea" v-model="query.warehouseAreaName" clearable filterable placeholder="全部货区" aria-label="筛选货区" @change="search"><el-option v-for="area in areas" :key="area" :label="area" :value="area"/></el-select>
        <el-select v-model="query.stockStatus" clearable placeholder="全部库存状态" aria-label="筛选库存状态" @change="search"><el-option label="零库存" value="zero"/><el-option label="需要补充" value="low"/><el-option label="库存正常" value="normal"/><el-option label="订购点未配置" value="unconfigured"/></el-select>
        <el-select v-if="showPartTypeFilter" v-model="query.partType" clearable placeholder="全部备件类型" aria-label="筛选备件类型" @change="search"><el-option v-for="item in partTypes" :key="item" :label="item === '未填写' ? '未分类' : item" :value="item"/></el-select>
        <el-select v-model="query.sort" aria-label="库存排序方式" @change="search"><el-option label="名称顺序" value="name"/><el-option label="库存从低到高" value="stockAsc"/><el-option label="库存从高到低" value="stockDesc"/><el-option label="编码顺序" value="codeAsc"/></el-select><el-button v-if="hasActiveFilters" @click="resetFilters">重置筛选</el-button>
      </div></details>
    </section>
    <section class="panel filter-panel inventory-desktop-filter">
      <div class="filter-row">
        <div class="filter-field">
          <label>车间</label>
          <el-select v-model="query.workshopCode" v-if="canSwitchStockWorkshop" placeholder="选择车间" style="width:100%" @change="workshopChanged">

            <el-option v-for="item in workshops" :key="item.code" :label="item.name" :value="item.code" />
          </el-select>
          <strong v-else>{{ workshopName(query.workshopCode) }}</strong>
        </div>
        <div class="filter-field">
          <label for="part-search">关键词</label>
          <el-input id="part-search" v-model="query.searchKeyword" clearable :placeholder="queryUsesArea ? '输入编码、名称、规格、品牌或库位' : '输入编码、名称或存放位置'" @keyup.enter="search" @clear="search">
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
        </div>
        <div v-if="queryUsesArea" class="filter-field">
          <label>货区</label>
          <el-select v-model="query.warehouseAreaName" clearable filterable placeholder="全部货区" style="width:100%" @change="search">
            <el-option v-for="area in areas" :key="area" :label="area" :value="area" />
          </el-select>
        </div>
        <div class="filter-field">
          <label>排序方式</label>
          <el-select v-model="query.sort" style="width:100%" @change="search">
            <el-option label="名称顺序" value="name" />
            <el-option label="库存从低到高" value="stockAsc" />
            <el-option label="库存从高到低" value="stockDesc" />
            <el-option label="编码顺序" value="codeAsc" />
          </el-select>
        </div>
        <div class="filter-actions">
          <el-button v-if="hasActiveFilters" text @click="resetFilters">重置</el-button>
          <el-button :loading="loading" @click="search">查询</el-button>
        </div>
      </div>
    </section>
    <div v-if="loadError" class="inventory-load-error panel" role="alert"><strong>库存列表加载失败</strong><span>{{loadError}}；当前显示的数据可能未更新。</span><el-button :disabled="loading" @click="refreshAll">重新加载</el-button></div>
    <details v-if="!nativeAndroid" class="inventory-summary" :open="overviewOpen" @toggle="rememberOverview($event.target.open)">
      <summary>库存概况 <span>{{ formatNumber(dashboard.partTypes) }} 种 · 低库存 {{ formatNumber(dashboard.lowStock) }} 条</span></summary>

      <section class="inventory-metric-grid" aria-label="库存指标">
        <component :is="queryUsesArea ? 'button' : 'div'" :type="queryUsesArea ? 'button' : undefined" class="overview-card" @click="queryUsesArea && (typeBreakdownVisible=true)"><div class="overview-top"><span>备件种类</span><span class="overview-icon"><el-icon><Tickets /></el-icon></span></div><div class="overview-value">{{ formatNumber(dashboard.partTypes) }}<small>种</small></div><div v-if="queryUsesArea" class="overview-note">查看类型构成 <el-icon><ArrowRight /></el-icon></div></component>
        <button v-if="queryUsesArea && !isRawEmployee(getUser())" type="button" class="overview-card overview-value-card" @click="goStatistics()"><div class="overview-top"><span>{{dashboard.missingPrice?'已知库存价值':'库存总价值'}}</span><span class="overview-icon"><el-icon><Money /></el-icon></span></div><div class="overview-value overview-currency">{{ formatCurrency(dashboard.totalValue) }}</div><div class="overview-note"><span>库存 × 不含税单价<template v-if="dashboard.missingPrice"> · {{ dashboard.missingPrice }} 条缺价格</template></span><el-icon><ArrowRight /></el-icon></div></button>
        <button v-if="dashboard.lowStock || query.lowStock" type="button" class="overview-card overview-alert" @click="showLowStock"><div class="overview-top"><span>低库存预警</span><span class="overview-icon"><el-icon><Warning /></el-icon></span></div><div class="overview-value">{{ formatNumber(dashboard.lowStock) }}<small>条</small></div><div class="overview-note">已达到或低于订购点 <el-icon><ArrowRight /></el-icon></div></button>
        <button v-if="!isRawEmployee(getUser()) && dashboard.missingReorderPoint" type="button" class="overview-card overview-quality" @click="goScoped('/data-quality', { issue:'missing_reorder_point' })"><div class="overview-top"><span>订购点未配置</span><span class="overview-icon"><el-icon><CircleClose /></el-icon></span></div><div class="overview-value">{{ formatNumber(dashboard.missingReorderPoint) }}<small>条</small></div><div class="overview-note">不参与低库存判断 <el-icon><ArrowRight /></el-icon></div></button>
      </section>
      <button v-if="!isRawEmployee(getUser())" type="button" class="inventory-stock-summary" @click="goStatistics()">
        <span class="stock-summary-heading"><strong>库存数量</strong><small>按单位分别统计</small></span>
        <span class="stock-unit-grid" :title="unitSummary"><span v-for="item in dashboard.unitTotals" :key="item.unit" class="stock-unit"><strong>{{ formatNumber(item.total) }}</strong><small>{{ item.unit }}</small></span><span v-if="!dashboard.unitTotals.length" class="stock-empty">暂无库存</span></span>
        <span class="stock-summary-link">查看统计 <el-icon><ArrowRight /></el-icon></span>
      </button>
    </details>
    <el-dialog v-model="columnConfigVisible" title="自定义列" width="min(440px,94vw)" align-center><div class="column-picker"><el-checkbox-group v-model="visibleColumns"><el-checkbox v-for="item in columnOptions" :key="item.value" :value="item.value">{{item.label}}</el-checkbox></el-checkbox-group></div></el-dialog>
    <el-dialog v-model="typeBreakdownVisible" title="备件种类与价值分布" width="min(1240px,96vw)" align-center>
      <p class="scope-dialog-note">按当前筛选统计各车间、货区；数量按单位列出，价值按库存 × 不含税单价计算。相同备件出现在多个货区时，货区种类数不能直接相加。</p>
      <div class="scope-dialog-total"><strong>共 {{ formatNumber(dashboard.partTypes) }} 种</strong><span>已知库存价值 {{ formatCurrency(dashboard.totalValue) }}</span><span v-if="dashboard.missingPrice">{{ dashboard.missingPrice }} 条缺少单价</span></div>
      <el-table class="scope-breakdown-table" :data="dashboard.scopeBreakdown || []" stripe max-height="58vh" empty-text="当前筛选没有库存">
        <el-table-column prop="workshopName" label="车间" width="110" fixed/><el-table-column prop="warehouseAreaName" label="货区" min-width="120" fixed/>
        <el-table-column v-for="type in ['易损件','质保件']" :key="type" :label="type"><el-table-column label="种类" width="75"><template #default="{row}">{{ scopeType(row,type).partTypes || 0 }}</template></el-table-column><el-table-column label="库存数量" min-width="155"><template #default="{row}">{{ quantities(scopeType(row,type).unitTotals) }}</template></el-table-column><el-table-column label="库存价值" min-width="150"><template #default="{row}">{{ formatCurrency(scopeType(row,type).totalValue) }}<small v-if="scopeType(row,type).missingPrice" class="scope-missing">{{ scopeType(row,type).missingPrice }} 条缺价格</small></template></el-table-column></el-table-column>
        <el-table-column label="合计价值" min-width="145"><template #default="{row}">{{ formatCurrency(row.totalValue) }}</template></el-table-column>
      </el-table>
      <template #footer><el-button @click="typeBreakdownVisible=false">关闭</el-button><el-button v-if="!isRawEmployee(getUser())" type="primary" @click="goStatistics()">查看统计大屏</el-button></template>
    </el-dialog>

    <section class="panel table-panel">
      <div class="table-toolbar">
        <div>
          <strong>{{ query.lowStock ? '低库存备件' : '库存明细' }}</strong>
          <span class="result-count">共 {{ total }} 条</span>
          <el-tag v-if="query.stockStatus" class="active-stock-filter" type="danger" closable @close="query.stockStatus='';search()">库存状态：{{stockStatusLabel}}</el-tag>
        </div>
        <div class="table-actions">
          <el-button v-if="query.lowStock" type="danger" plain size="small" @click="clearLowStock">退出预警筛选</el-button>
          <template v-if="!nativeAndroid">
            <el-button v-if="$showControl(canEditAny)" v-write="canEditAny" :disabled="!canEditAny" size="small" @click="openImport">导入备件</el-button>
            <el-button v-if="$showControl(canEditAny)" :disabled="!canEditAny || !total || loading || exporting" :loading="exporting" size="small" @click="exportCurrent">导出备件</el-button>
            <el-button v-if="$showControl(canEditAny)" v-write="canEditAny" type="primary" size="small" @click="openCreate"><el-icon><Plus /></el-icon>新增备件</el-button>
          </template>
        </div>
      </div>

      <div v-if="selectedRows.length" class="selection-toolbar">
        <el-checkbox :model-value="allFilteredSelected" :indeterminate="!allFilteredSelected" aria-label="选择当前页全部" @change="toggleCurrentPage" />
        <span class="selection-count" aria-live="polite">已选 {{ selectedRows.length }} 条</span>
        <button v-if="total > list.length && !allFilteredSelected" type="button" class="select-filtered-link" :disabled="selectingAll || loading" @click="selectAllFiltered">选择全部 {{ total }} 条筛选结果</button>
        <span v-else-if="allFilteredSelected" class="all-selected-label">已选全部筛选结果</span>
        <span class="selection-toolbar-spacer" />
        <el-dropdown trigger="click" @command="command=>command==='stock'?openBatch():openBatchDelete()">
          <el-button v-write size="small">批量操作<el-icon class="el-icon--right"><ArrowDown /></el-icon></el-button>
          <template #dropdown><el-dropdown-menu><el-dropdown-item command="stock">批量出入库</el-dropdown-item><el-dropdown-item command="delete">批量删除</el-dropdown-item></el-dropdown-menu></template>
        </el-dropdown>
        <el-button size="small" text @click="clearSelection">取消选择</el-button>
      </div>

      <div class="mobile-parts" v-loading="loading">
        <article v-for="row in list" :key="row._id" class="mobile-part">
          <header><el-checkbox v-if="$showControl(canEditAny)" :disabled="!canEditWorkshop(row.workshopCode)" :aria-label="'选择 '+row.materialDesc" :model-value="selectedRows.some(item=>item._id===row._id)" @change="value=>inventoryTable?.toggleRowSelection(row,value)"/><strong>{{ row.materialDesc || '未命名备件' }}</strong></header>
          <div class="mobile-part-summary"><code v-if="row.materialCode">{{ row.materialCode }}</code><b :class="{'is-low':isLow(row)}"><small>库存</small>{{ formatNumber(row.totalStock) }} {{ row.unit || '个' }}</b></div>
          <p v-if="row.spec && row.spec!==row.materialDesc" class="mobile-part-spec">规格：{{ row.spec }}</p><p v-if="locationText(row)" class="mobile-part-location">{{ locationText(row) }}</p>
          <footer><div class="mobile-part-state"><el-tag :type="inventoryHealth(row).type" size="small">{{ stockQuantityLabel(row) }}</el-tag></div><div class="mobile-part-actions"><el-button v-write="canEditWorkshop(row.workshopCode)" v-if="$showControl(canEditWorkshop(row.workshopCode))" link :disabled="loading || !!loadError" @click="openStock(row)">出入库</el-button><el-button v-if="locationAction(row)" link @click="locate3d(row)">{{ locationAction(row) }}</el-button><el-button link @click="openDetail(row)">详情</el-button></div></footer>
        </article><el-empty v-if="!loading&&!loadError&&!list.length" description="没有找到符合条件的备件"/>
      </div>
      <el-table v-if="!nativeAndroid" class="desktop-inventory-table" ref="inventoryTable" :data="list" v-loading="loading" row-key="_id" empty-text="没有找到符合条件的备件" @selection-change="onSelectionChange">
        <el-table-column v-if="$showControl(canEditAny)" type="selection" width="48" reserve-selection :selectable="row=>canEditWorkshop(row.workshopCode)" />
        <el-table-column label="名称" min-width="230" fixed="left">
          <template #default="{ row }">
            <strong class="material-name-cell" :title="row.materialDesc">{{ row.materialDesc || '未命名备件' }}</strong>
          </template>
        </el-table-column>
        <el-table-column prop="materialCode" label="物料编码" width="138">
          <template #default="{ row }"><code class="material-code-cell">{{ row.materialCode || '-' }}</code></template>
        </el-table-column>
        <el-table-column v-if="columnVisible('spec')" prop="spec" label="规格型号" min-width="220" show-overflow-tooltip>
          <template #default="{ row }"><span class="spec-cell">{{ row.spec || '—' }}</span></template>
        </el-table-column>
        <el-table-column v-if="columnVisible('partType')" prop="partType" min-width="118" show-overflow-tooltip>
          <template #header><div class="table-filter-head"><span>备件类型</span><el-popover v-if="showPartTypeFilter" trigger="click" placement="bottom" :width="210"><template #reference><button class="header-filter-button" :class="{active:query.partType}" title="筛选备件类型"><el-icon><Filter /></el-icon></button></template><el-select v-model="query.partType" clearable filterable placeholder="全部类型" style="width:100%" @change="search"><el-option v-for="item in partTypes" :key="item" :label="item === '未填写' ? '未分类' : item" :value="item" /></el-select></el-popover></div></template>
          <template #default="{ row }">{{ row.partType || '—' }}</template>
        </el-table-column>
        <el-table-column v-if="columnVisible('model')" label="绑定模型" min-width="160"><template #default="{row}">{{ row.categoryModelName || (queryUsesArea ? '未绑定' : '—') }}</template></el-table-column>
        <el-table-column v-if="columnVisible('workshop')" prop="workshopName" min-width="112" show-overflow-tooltip>
          <template #header><div class="table-filter-head"><span>所属车间</span><el-popover v-if="canSwitchStockWorkshop" trigger="click" placement="bottom" :width="210"><template #reference><button class="header-filter-button" :class="{active:query.workshopCode}" title="筛选车间"><el-icon><Filter /></el-icon></button></template><el-select v-model="query.workshopCode" placeholder="选择车间" style="width:100%" @change="workshopChanged"><el-option v-for="item in workshops" :key="item.code" :label="item.name" :value="item.code" /></el-select></el-popover></div></template>
        </el-table-column>
        <el-table-column v-if="columnVisible('location')" class-name="inventory-location-column" min-width="190">
          <template #header><div class="table-filter-head"><span>{{queryUsesArea?'货区 / 库位':'存放位置'}}</span><el-popover v-if="queryUsesArea" trigger="click" placement="bottom" :width="230"><template #reference><button class="header-filter-button" :class="{active:query.warehouseAreaName}" title="筛选货区"><el-icon><Filter /></el-icon></button></template><el-select v-model="query.warehouseAreaName" clearable filterable placeholder="全部货区" style="width:100%" @change="search"><el-option v-for="area in areas" :key="area" :label="area" :value="area" /></el-select></el-popover></div></template>
          <template #default="{ row }">
            <span class="inventory-location-value">{{ locationText(row) || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="当前库存" width="112" align="center" sortable :sort-method="(a,b) => a.totalStock-b.totalStock">
          <template #default="{ row }">
            <span class="stock-number" :class="{ 'is-low': isLow(row) }">{{ row.totalStock }}</span>
            <span style="margin-left:4px;color:#8a93a4;font-size:11px">{{ row.unit || '个' }}</span>
          </template>
        </el-table-column>
        <el-table-column v-if="columnVisible('reorderPoint')" label="订购点" width="100" align="center">
          <template #default="{ row }">{{ row.reorderPoint ?? '-' }}</template>
        </el-table-column>
        <el-table-column v-if="columnVisible('status')" width="132" align="center">
          <template #header><div class="table-filter-head is-center stock-filter-head"><span>库存状态</span><el-popover trigger="click" placement="bottom" :width="210"><template #reference><button type="button" class="header-filter-button" :class="{active:query.stockStatus}" :aria-label="query.stockStatus?`库存状态已筛选：${stockStatusLabel}`:'筛选库存状态'" :title="query.stockStatus?`已筛选：${stockStatusLabel}，点击更改`:'筛选库存状态'"><el-icon><Filter /></el-icon><span v-if="query.stockStatus" class="selected-filter-label">{{stockStatusLabel}}</span></button></template><el-select v-model="query.stockStatus" clearable placeholder="全部状态" style="width:100%" @change="search"><el-option label="零库存" value="zero"/><el-option label="需要补充" value="low"/><el-option label="库存正常" value="normal"/><el-option label="订购点未配置" value="unconfigured"/></el-select><el-button v-if="query.stockStatus" class="clear-status-filter" link type="primary" @click="query.stockStatus='';search()">清除库存状态筛选</el-button></el-popover></div></template>
          <template #default="{ row }">
            <el-tag :type="inventoryHealth(row).type" effect="light" round size="small">
              {{ inventoryHealth(row).label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="160" align="right" fixed="right">
          <template #header>
            <div class="inventory-action-heading">
              <span>操作</span>
              <button type="button" class="inventory-row-icon" aria-label="自定义列" title="自定义列" @click="columnConfigVisible=true"><el-icon aria-hidden="true"><Setting /></el-icon></button>
            </div>
          </template>
          <template #default="{ row }">
            <div class="inventory-row-actions">
              <el-button v-write="canEditWorkshop(row.workshopCode)" v-if="$showControl(canEditWorkshop(row.workshopCode))" link type="primary" @click="openStock(row)">出入库</el-button>
              <button v-if="locationAction(row)" type="button" class="inventory-row-icon" :aria-label="`${row.materialDesc || row.materialCode}：${locationAction(row)}`" :title="locationAction(row)" @click="locate3d(row)"><el-icon aria-hidden="true"><Location /></el-icon></button>
              <button type="button" class="inventory-row-icon" :aria-label="`查看${row.materialDesc || row.materialCode}详情`" title="查看详情" @click="openDetail(row)"><el-icon aria-hidden="true"><View /></el-icon></button>
            </div>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-bar" :class="{'is-single-page':total<=query.pageSize}">

        <el-pagination
          v-model:current-page="query.page"
          v-model:page-size="query.pageSize"
          :total="total"
          :page-sizes="[20, 50, 100]"
          layout="sizes, prev, pager, next" :pager-count="5"
          @current-change="load"
          @size-change="search"
        />
      </div>
    </section>

    <el-dialog v-if="detailVisible" v-model="detailVisible" title="备件详情" class="inventory-detail-dialog" width="min(900px, 94vw)" :show-close="false" align-center append-to-body @close="detailVisible=false">
      <template #header="{ titleId }">
        <div class="inventory-dialog-heading">
          <h2 :id="titleId">备件详情</h2>
          <button v-if="nativeAndroid && currentPart && canEditWorkshop(currentPart.workshopCode)" v-write="canEditWorkshop(currentPart.workshopCode)" type="button" class="detail-stock-action" :disabled="loading || !!loadError || reserveSaving" @click="openStock(currentPart, true)">出入库</button>
          <button type="button" class="inventory-detail-close" data-workbench-close aria-label="关闭备件详情" @click="detailVisible=false">
            <el-icon aria-hidden="true"><Close /></el-icon>
          </button>
        </div>
      </template>
          <div v-if="currentPart" class="detail-card">
            <div class="detail-card-body">
              <div class="detail-hero">
                <div class="detail-heading">
                  <h2>{{ currentPart.materialDesc }}</h2>
                  <p>{{ currentPart.materialCode }}</p>
                </div>
                <div class="detail-stock">
                  <strong>{{ currentPart.totalStock }} {{ currentPart.unit || '个' }}</strong>
                  <span>当前库存</span>
                </div>
              </div>
              <PartModelDetail :key="currentPart._id" :suppress-empty-visual="usesTextPartLocation(currentPart.workshopCode)" :initially-open="detailShowsModel" :part="currentPart" :compact="nativeAndroid" :collapsible="nativeAndroid" :inventory-return="route.fullPath" :hide-document-link="!nativeAndroid" />
              <div v-if="detailLocation.primary || detailShowsWorkshop" class="drawer-section">
                <h3 v-if="!nativeAndroid">{{ usesTextPartLocation(currentPart.workshopCode) ? '备件归属' : '库存与位置' }}</h3>
                <dl v-if="nativeAndroid" class="compact-detail-fields">
                  <div v-if="detailShowsWorkshop" class="detail-field-wide"><dt>所属车间</dt><dd>{{ currentPart.workshopName }}</dd></div>
                  <div v-if="detailLocation.primary" class="detail-field-wide"><dt>存放位置</dt><dd>{{ detailLocation.primary }}<small v-if="detailLocation.secondary">{{ detailLocation.secondary }}</small></dd></div>
                </dl>
                <dl v-else class="detail-fields">
                  <div v-for="[label, value, wide] in desktopLocationFields" :key="label" class="detail-field" :class="{'detail-field-wide':wide}">
                    <dt>{{ label }}</dt><dd>{{ value }}</dd>
                  </div>
                </dl>
              </div>
              <div v-if="showReserveSettings" class="drawer-section detail-reserve">
                <div class="detail-reserve-heading">
                  <h3>储备设置</h3>
                  <button v-if="canEditWorkshop(currentPart.workshopCode) && !reserveEditing" v-write="canEditWorkshop(currentPart.workshopCode)" type="button" class="detail-stock-action" @click="editReserve">编辑储备</button>
                </div>
                <form v-if="reserveEditing" class="detail-reserve-form" @submit.prevent="saveReserve">
                  <label>最高储备<input v-model="reserveForm.maxStock" type="number" min="0" step="0.0001" inputmode="decimal" :disabled="reserveSaving" /></label>
                  <label>订购值<input v-model="reserveForm.reorderPoint" type="number" min="0" step="0.0001" inputmode="decimal" :disabled="reserveSaving" /></label>
                  <div class="detail-reserve-actions">
                    <el-button :disabled="reserveSaving" @click="reserveEditing=false">取消</el-button>
                    <el-button v-write="canEditWorkshop(currentPart.workshopCode)" native-type="submit" type="primary" :loading="reserveSaving">保存储备</el-button>
                  </div>
                </form>
                <dl v-else class="compact-detail-fields">
                  <div><dt>最高储备</dt><dd>{{ currentPart.maxStock ?? '未设置' }}</dd></div>
                  <div><dt>订购值</dt><dd>{{ currentPart.reorderPoint ?? '未设置' }}</dd></div>
                </dl>
              </div>
              <div v-if="detailMaterialFields.length" class="drawer-section detail-material-section">
                <h3>物料信息</h3>
                <dl :class="nativeAndroid ? 'compact-detail-fields' : 'detail-fields'">
                  <div v-for="[label, value, wide] in detailMaterialFields" :key="label" :class="{ 'detail-field': !nativeAndroid, 'detail-field-wide': wide }">
                    <dt>{{ label }}</dt><dd><el-tag v-if="label==='盘点状态'" :type="inventoryTag(value)" effect="plain" size="small">{{ value }}</el-tag><template v-else>{{ value }}</template></dd>
                  </div>
                </dl>
              </div>
            </div>
            <div class="detail-card-footer">
              <router-link v-if="desktopDocumentsRoute" :to="desktopDocumentsRoute" custom v-slot="{ href, navigate }">
                <el-button tag="a" :href="href" @click="navigate">查找备件资料</el-button>
              </router-link>
              <el-button v-if="canBindModel(currentPart) && (!usesTextPartLocation(currentPart.workshopCode) || currentPart.categoryModelId)" @click="openBinding(currentPart)">绑定 / 更换模型</el-button>
              <el-button v-write="canEditWorkshop(currentPart.workshopCode)" v-if="!nativeAndroid && ($showControl(canEditWorkshop(currentPart.workshopCode)))" @click="openEdit(currentPart)">编辑信息</el-button>
              <el-button v-write="canEditWorkshop(currentPart.workshopCode)" v-if="!nativeAndroid && $showControl(canEditWorkshop(currentPart.workshopCode))" type="danger" plain @click="removePart(currentPart)">删除备件</el-button>
              <el-button v-if="isLow(currentPart)" type="danger" plain @click="goReplenishment"><el-icon><ShoppingCartFull /></el-icon>补货</el-button>
            </div>
          </div>
    </el-dialog>

    <el-dialog v-model="bindingVisible" title="绑定备件模型" width="min(680px,94vw)" append-to-body destroy-on-close>
      <p>{{ bindingTarget?.materialDesc }}</p>
      <PartModelBinding v-model="bindingId" :workshop-code="bindingTarget?.workshopCode" />
      <template #footer><el-button @click="bindingVisible=false">取消</el-button><el-button v-if="!nativeAndroid" type="primary" :loading="bindingSaving" @click="saveBinding">保存绑定</el-button></template>
    </el-dialog>
    <el-dialog v-model="createVisible" title="新增备件" class="ledger-entry-dialog ledger-create-dialog" width="min(860px, 96vw)" destroy-on-close>
      <el-form label-position="left" label-width="112px" require-asterisk-position="right" class="part-form-grid ledger-form">
        <el-form-item label="所属车间" required><el-select v-model="createForm.workshopCode"><el-option v-for="item in editableWorkshops" :key="item.code" :label="item.name" :value="item.code" /></el-select></el-form-item>
        <el-form-item label="库存量"><el-input-number v-model="createForm.totalStock" :min="0" :max="999999999" :controls="false" /></el-form-item>
        <el-form-item label="物料编码" required><el-input v-model="createForm.materialCode" maxlength="60" /></el-form-item>
        <el-form-item label="不含税单价"><el-input-number v-model="createForm.price" :min="0" :precision="2" :controls="false" placeholder="选填" /></el-form-item>
        <el-form-item label="物料名称" required><el-input v-model="createForm.materialDesc" maxlength="300" /></el-form-item>
        <el-form-item label="订购点"><el-input-number v-model="createForm.reorderPoint" :min="0" :controls="false" placeholder="选填" /></el-form-item>
        <el-form-item label="单位" required><el-select v-if="createUsesArea" v-model="createForm.unit" filterable allow-create default-first-option><el-option v-for="unit in ['个','根','米','台','套','条','只','件']" :key="unit" :value="unit" :label="unit" /></el-select><el-input v-else model-value="个" disabled /></el-form-item>
        <el-form-item label="最高储备"><el-input-number v-model="createForm.maxStock" :min="0" :controls="false" placeholder="选填" /></el-form-item>
        <el-form-item label="规格型号"><el-input v-model="createForm.spec" maxlength="180" placeholder="选填" /></el-form-item>
        <el-form-item label="用途"><el-input v-model="createForm.usageDescription" maxlength="300" placeholder="选填" /></el-form-item>
        <el-form-item label="备件类型"><el-input v-model="createForm.partType" maxlength="80" placeholder="例如：易损件" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="createForm.remark" maxlength="500" placeholder="选填" /></el-form-item>
        <PartLocationEntry v-model="createLocation" v-model:area="createForm.warehouseAreaName" :workshop-code="createForm.workshopCode" :workshop-name="workshops.find(w=>w.code===createForm.workshopCode)?.name" />
      </el-form>
      <section class="ledger-model-section"><h3>3D 模型展示</h3><el-radio-group v-model="createModelMode"><el-radio value="bound">关联指定模型</el-radio><el-radio v-if="createUsesArea" value="public">使用公共模型</el-radio><el-radio v-else value="unbound">未绑定模型</el-radio></el-radio-group>
        <PartModelBinding v-if="createModelMode==='bound'" v-model="createForm.modelId" :workshop-code="createForm.workshopCode" />
        <el-alert v-else-if="createUsesArea" title="未关联专属模型，将显示公共模型，可后续更换。" type="warning" :closable="false" show-icon />
      </section><p class="ledger-form-note">单价、订购点、最高储备等选填项留空表示未配置；同编码物料已有模型绑定时沿用原绑定。</p>
      <template #footer><el-button @click="createVisible=false">取消</el-button><el-button v-write type="primary" :loading="createSubmitting" @click="submitCreate">{{ createUsesArea && createModelMode==='public' ? '使用公共模型并保存' : '保存备件' }}</el-button></template>
    </el-dialog>

    <el-dialog v-model="editVisible" title="编辑备件信息" width="min(760px, 96vw)" align-center append-to-body destroy-on-close>
      <el-alert title="库存数量请通过“出入库”调整，编辑信息不会改写历史流水。" type="info" :closable="false" show-icon />
      <el-form label-position="top" class="part-form-grid">
        <el-form-item label="所属车间"><el-input :model-value="workshopName(editForm.workshopCode)" disabled /></el-form-item>
        <el-form-item label="物料编码" required><el-input v-model="editForm.materialCode" maxlength="60" /></el-form-item>
        <el-form-item label="物料名称" required class="span-2"><el-input v-model="editForm.materialDesc" maxlength="300" /></el-form-item>
        <el-form-item label="规格型号"><el-input v-model="editForm.spec" maxlength="180" /></el-form-item>
        <el-form-item label="备件类型"><el-input v-model="editForm.partType" maxlength="80" /></el-form-item>
        <el-form-item label="绑定模型" class="span-2"><PartModelBinding v-model="editForm.modelId" :workshop-code="editForm.workshopCode" :disabled="!canBindModel(editTarget)" /></el-form-item>
        <el-form-item label="品牌"><el-input v-model="editForm.brand" maxlength="100" /></el-form-item>
        <el-form-item label="单位"><el-input v-model="editForm.unit" :disabled="!editUsesArea" maxlength="20" /></el-form-item>
        <el-form-item v-if="editUsesArea" label="货区 / 仓库" required><WarehouseAreaPicker v-model="editForm.warehouseAreaName" :workshop-code="editForm.workshopCode" :workshop-name="workshops.find(w=>w.code===editForm.workshopCode)?.name" /></el-form-item>
        <el-form-item v-if="editUsesArea" label="六位库位码"><el-input v-model="editForm.locationCode" maxlength="6" placeholder="例如：011101；无固定库位可留空" /></el-form-item>
        <el-form-item v-if="editUsesArea&&!editForm.locationCode" label="无固定库位说明" class="span-2"><el-input v-model="editForm.locationNote" maxlength="200" placeholder="例如：货区内待确认位置" /></el-form-item>
        <el-form-item v-if="!editUsesArea" label="存放位置" class="span-2"><el-input v-model="editForm.locationNote" maxlength="200" /></el-form-item>
        <el-form-item label="订购点"><el-input-number v-model="editForm.reorderPoint" :min="0" controls-position="right" style="width:100%" /></el-form-item>
        <el-form-item label="最高储备"><el-input-number v-model="editForm.maxStock" :min="0" controls-position="right" style="width:100%" /></el-form-item>
        <el-form-item label="不含税单价"><el-input-number v-model="editForm.price" :min="0" :precision="2" controls-position="right" style="width:100%" /></el-form-item>
        <el-form-item label="用途"><el-input v-model="editForm.usageDescription" maxlength="300" /></el-form-item>
        <el-form-item label="备注" class="span-2"><el-input v-model="editForm.remark" type="textarea" :rows="2" maxlength="500" show-word-limit /></el-form-item>
      </el-form>
      <template #footer><el-button @click="editVisible=false">取消</el-button><el-button v-write type="primary" :loading="editSubmitting" @click="submitEdit">保存修改</el-button></template>
    </el-dialog>

    <el-dialog v-model="importVisible" title="导入备件台账" class="ledger-entry-dialog" width="min(820px, 96vw)" :close-on-click-modal="!importBusy" :close-on-press-escape="!importBusy" :show-close="!importBusy" destroy-on-close>
      <el-form label-position="left" label-width="112px" class="ledger-form import-workshop-form">
        <el-form-item label="导入到车间" required>
          <el-select v-if="importIsAdmin" v-model="importWorkshopCode" placeholder="请选择目标车间" :disabled="importBusy">
            <el-option v-for="item in editableWorkshops" :key="item.code" :label="item.name" :value="item.code" />
          </el-select>
          <el-input v-else :model-value="workshopName(importAssignedWorkshop)" readonly />
        </el-form-item>
      </el-form>
      <div class="import-template-actions"><el-button v-if="!nativeAndroid" class="template-download" :disabled="!importWorkshopCode || importBusy" :loading="templateDownloading" @click="downloadImportTemplate"><el-icon><Download /></el-icon>下载导入模板</el-button><el-button link class="model-name-link" :disabled="importBusy" @click="router.push('/model-library')">查看模型名称 <el-icon><ArrowRight /></el-icon></el-button></div>
      <el-upload v-write ref="importUploadRef" class="ledger-upload" drag :disabled="!importWorkshopCode || importBusy" :auto-upload="false" :limit="1" accept=".xlsx" :on-change="handleImportFile" :on-remove="clearImportFile">
        <WorkbookUploadMark /><div class="el-upload__text">拖入 .xlsx 文件，或<em>点击选择</em></div>
      </el-upload>
      <details class="import-field-details"><summary>填写说明与示例</summary>
      <table v-if="!importPreview" class="import-example"><caption>填写示例</caption><thead><tr><th>物料编码</th><th>物料名称</th><th>模型名称</th></tr></thead><tbody><tr><td>502000268</td><td>微型断路器 IC65N</td><td>微型断路器1P</td></tr><tr><td>502000300</td><td>交流接触器</td><td>交流接触器</td></tr></tbody></table>
      <div class="import-rule-box"><p><b>1</b> 模型名称留空：保留原绑定；新备件未绑定时使用公共模型。</p></div>
      <p>物料编码 · 物料名称 · 单位 · 规格型号 · 备件类型 · 库存量 · 订购点 · 最高储备 · 不含税单价 · 用途 · 备注 · 模型名称<template v-if="importWorkshopCode!=='qu_making'"> · 货区 · 六位库位码</template> · 存放位置。单价和储备等选填项留空表示未配置。</p></details>
      <el-table v-if="importPreview?.sample?.length && !importPreview.errorCount" :data="importPreview.sample" border max-height="240" class="ledger-sample-table"><el-table-column prop="materialCode" label="物料编码" width="145" /><el-table-column prop="materialDesc" label="物料名称" min-width="180" /><el-table-column prop="totalStock" label="库存量" width="85" /><el-table-column prop="modelName" label="模型名称" min-width="150"><template #default="{row}">{{ row.modelName || '沿用现有绑定或公共模型' }}</template></el-table-column></el-table>
      <div v-if="importPreview" class="import-preview" :class="{'has-errors':importPreview.errorCount}"><div class="import-preview-head"><strong>{{ workshopName(importPreview.workshopCode) }} · {{ importPreview.errorCount ? `发现 ${importPreview.errorCount} 个问题` : `校验通过，共 ${importPreview.total} 条` }}</strong><el-button v-if="importPreview.errorCount" type="warning" plain :loading="errorReportDownloading" @click="downloadImportErrorReport">下载错误修正台账</el-button></div><el-table v-if="importPreview.errors?.length" :data="importPreview.errors" size="small" border max-height="220"><el-table-column prop="row" label="行" width="64"/><el-table-column prop="field" label="字段" width="110"/><el-table-column prop="reason" label="原因" min-width="190"/><el-table-column prop="suggestion" label="修改建议" min-width="190"/></el-table></div>
      <template #footer><el-button :disabled="importPreviewing || importSubmitting" @click="importVisible=false">取消</el-button><el-button v-if="!nativeAndroid && (importPreview && !importPreview.errorCount)" v-write type="primary" :loading="importSubmitting" @click="submitImport">确认导入</el-button><el-button v-else v-write type="primary" :disabled="!importFile || !importWorkshopCode" :loading="importPreviewing" @click="previewImport">校验文件</el-button></template>
    </el-dialog>

    <el-dialog v-model="deleteVisible" title="批量删除备件" width="min(800px, 96vw)" :close-on-click-modal="!deleteSubmitting" :close-on-press-escape="!deleteSubmitting" :show-close="!deleteSubmitting" destroy-on-close>
      <p class="delete-summary">本次选择 {{ deletePreview.results.length }} 条，<strong>可删除 {{ deletePreview.eligibleCount }} 条</strong><span v-if="deletePreview.blockedCount">，{{ deletePreview.blockedCount }} 条不能删除，将保留</span>。</p>
      <p class="form-tip">只删除下方“可删除”记录，历史流水保留。提交时会再次校验库存、盘点和设备关系。</p>
      <el-table :data="deletePreview.results" max-height="350" border>
        <el-table-column prop="materialCode" label="物料编码" width="130" />
        <el-table-column prop="materialDesc" label="备件名称" min-width="210" />
        <el-table-column label="校验结果" min-width="250"><template #default="{row}"><span :class="row.canDelete?'deletion-allowed':'deletion-blocked'">{{ row.canDelete?'可删除':row.reason }}</span></template></el-table-column>
      </el-table>
      <template #footer><el-button :disabled="deleteSubmitting" @click="deleteVisible=false">取消</el-button><el-button v-write type="danger" :disabled="!deletePreview.eligibleCount" :loading="deleteSubmitting" @click="submitBatchDelete">确认删除 {{ deletePreview.eligibleCount }} 条</el-button></template>
    </el-dialog>

    <el-dialog v-model="stockVisible" title="库存调整" class="stock-adjust-dialog" width="min(460px, 92vw)" :close-on-click-modal="false" :close-on-press-escape="!stockSubmitting" :show-close="!stockSubmitting" :before-close="closeStock" destroy-on-close>
      <template v-if="stockPart">
        <div class="detail-hero stock-adjust-part">
          <div><h2 style="font-size:16px">{{ stockPart.materialDesc }}</h2><p>{{ stockPart.materialCode }}</p></div>
          <div class="detail-stock"><strong style="font-size:23px">{{ stockPart.totalStock }}</strong><span>{{ nativeAndroid ? '当前库存' : '调整前库存' }}</span></div>
        </div>
        <el-alert v-if="movementReasonsError" :title="movementReasonsError" type="error" :closable="false"><el-button text :loading="movementReasonsLoading" @click="loadOperationOptions">重试原因分类</el-button></el-alert>
        <el-form label-position="top" class="stock-adjust-form" :disabled="stockSubmitting">
          <div class="stock-adjust-quantity-row">
            <el-form-item label="操作类型">
              <el-segmented v-model="stockForm.type" :options="[{label:'入库',value:'in'},{label:'出库',value:'out'}]" block />
            </el-form-item>
            <el-form-item :label="nativeAndroid ? `数量（${stockPart.unit || '个'}）` : '数量'">
              <el-input-number v-model="stockForm.quantity" :min="0" :max="999999" :step="stockQuantityStep(stockPart?.unit)" :controls="!nativeAndroid" controls-position="right" style="width:100%" aria-label="本次出入库数量" />
              <small v-if="!nativeAndroid" class="field-hint">{{ stockPart?.unit || '个' }}，数量须大于0，最多4位小数</small>
            </el-form-item>
          </div>
          <el-form-item label="原因分类" required><el-select v-model="stockForm.reasonCode" placeholder="请选择原因" style="width:100%"><el-option v-for="item in currentReasonOptions" :key="item.value" :label="item.label" :value="item.value" /></el-select></el-form-item>
          <el-form-item :label="nativeAndroid ? '补充说明（选填）' : '原因说明'"><el-input v-model="stockForm.reasonDetail" type="textarea" :rows="2" maxlength="200" :show-word-limit="!nativeAndroid" placeholder="可填写维修内容、送货单或补充说明" /></el-form-item>
          <el-form-item v-if="!nativeAndroid" label="领用/经办人"><el-input v-model="stockForm.recipient" maxlength="50" placeholder="填写本次领用人或经办人" /></el-form-item>
        </el-form>
        <p v-if="nativeAndroid" class="stock-adjust-operator"><span>经办人</span><strong>{{ getUser()?.displayName || getUser()?.username || '当前账号' }}</strong></p>
        <p v-if="stockError" class="stock-submit-error" role="alert">{{stockError}}</p>
        <p v-if="!nativeAndroid" class="form-tip">出库数量不能超过当前库存。</p>
      </template>
      <template #footer>
        <el-button :disabled="stockSubmitting" @click="closeStock()">取消</el-button>
        <el-button v-write type="primary" :loading="stockSubmitting" @click="submitStock">确认调整</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="batchVisible" title="批量出入库" width="min(820px, 96vw)" destroy-on-close>
      <el-form label-position="top"><div class="stock-meta-grid"><el-form-item label="操作类型"><el-segmented v-model="batchForm.type" :options="[{label:'批量入库',value:'in'},{label:'批量出库',value:'out'}]" block /></el-form-item><el-form-item label="原因分类" required><el-select v-model="batchForm.reasonCode" placeholder="请选择原因" style="width:100%"><el-option v-for="item in batchReasonOptions" :key="item.value" :label="item.label" :value="item.value" /></el-select></el-form-item></div><el-form-item label="领用/经办人"><el-input v-model="batchForm.recipient" maxlength="50" placeholder="填写本次领用人或经办人" /></el-form-item><el-form-item label="原因说明"><el-input v-model="batchForm.reasonDetail" type="textarea" :rows="2" maxlength="200" show-word-limit /></el-form-item></el-form>
      <el-table :data="batchRows" border max-height="320"><el-table-column label="备件" min-width="300"><template #default="{row}"><div class="material-cell"><strong>{{ row.materialDesc }}</strong><span>{{ row.materialCode }} · 当前 {{ row.totalStock }} {{ row.unit }}</span></div></template></el-table-column><el-table-column label="本次数量" width="180"><template #default="{row}"><el-input-number v-model="row.quantity" :min="0" :max="batchForm.type==='out'?Number(row.totalStock):999999" :step="stockQuantityStep(row.unit)" controls-position="right" style="width:100%" :aria-label="`${row.materialCode} 本次数量`" /></template></el-table-column></el-table>
      <template #footer><el-button @click="batchVisible=false">取消</el-button><el-button v-write type="primary" :loading="batchSubmitting" @click="submitBatch">确认批量调整</el-button></template>
    </el-dialog>
  </div>
</template>

<style scoped>
.stock-filter-head{flex-wrap:wrap;gap:6px}.header-filter-button{min-width:28px;min-height:28px;border-radius:5px}.header-filter-button.active{display:inline-flex;gap:5px;align-items:center;padding:4px 7px;border:1px solid var(--primary);background:#fff0f2;color:var(--primary);font-weight:700;box-shadow:0 0 0 1px #bd203512}.header-filter-button:focus-visible{outline:2px solid var(--primary);outline-offset:2px}.selected-filter-label{font-size:12px;white-space:nowrap}.clear-status-filter{margin-top:10px}.inventory-load-error{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px;color:#9b2637;background:#fff3f4}.inventory-load-error span{font-size:14px}.inventory-load-error .el-button{margin-left:auto}
.stock-adjust-part{margin-bottom:18px}
.stock-adjust-quantity-row{display:contents}
</style>
<script setup>
import {isAppSurface} from '../app/surface.mjs'
import {useAppPullRefresh} from '../app/pull-refresh.mjs'
import { useVisiblePageRefresh } from '../utils/visible-page-refresh.mjs'
const nativeAndroid=isAppSurface()

import PartModelDetail from '../components/PartModelDetail.vue'
import { displayedPartModel } from '../utils/bound-part-model.mjs'
import { showPartPrice, textPartLocation, usesTextPartLocation } from '../utils/inventory-presentation.mjs'
import PartModelBinding from '../components/PartModelBinding.vue'
import WorkbookUploadMark from '../components/WorkbookUploadMark.vue'
import WarehouseAreaPicker from '../components/WarehouseAreaPicker.vue'
import PartLocationEntry from '../components/PartLocationEntry.vue'
import { emptyPartLocation, locationEntryPayload } from '../utils/part-location-entry.mjs'
import { collectFilteredParts } from '../utils/selection.mjs'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { batchAssignPartCategoryModel, batchDeleteParts, batchUpdateStock, createPart, deletePart, downloadPartsImportErrorReport, downloadPartsImportTemplate, exportParts, getDashboard, getFilters, getMovementReasons, getPart, getParts, importParts, previewPartsImport, updatePart, updateStock } from '../api'
import { isRawEmployee } from '../utils/feature-access.mjs'
import { canEditAnyWorkshop, canEditWorkshop, getToken, getUser } from '../auth'
import { INVENTORY_SCOPE_KEYS, canReadAllStockWorkshops, defaultInventoryWorkshop, initialInventoryWorkshop, inventoryScope, inventoryRouteQuery, stockReadScope } from '../utils/inventory-scope.mjs'
import { parseStockQuantity, stockQuantityStep } from '../utils/stock-quantity.mjs'
import { stockHealth } from '../utils/stock-health.mjs'
import { boundedPage, createListViewState, selectedRowsFromIds } from '../utils/list-view-state.mjs'
import { partDocumentsRoute } from '../utils/spare-documents.mjs'

const router = useRouter()
const route = useRoute()
const initialViewToken = getToken()
function readStored(key, fallback) { try { const value=JSON.parse(window.localStorage.getItem(key)||'null'); return value ?? fallback } catch { return fallback } }
const overviewStorageKey = `spare-parts-inventory-overview:${getUser()?.id || 'unknown'}`
function initialOverview(){try{const stored=JSON.parse(sessionStorage.getItem(overviewStorageKey));if(typeof stored==='boolean')return stored}catch{}return window.innerWidth>760 && window.innerHeight>=850}
const overviewOpen = ref(initialOverview())
function rememberOverview(open){overviewOpen.value=open;try{sessionStorage.setItem(overviewStorageKey,JSON.stringify(open))}catch{}}
const loading = ref(false)
const loadError = ref('')
const list = ref([])
const total = ref(0)
const areas = ref([])
const partTypes = ref([])
const workshops = ref([])
const dashboard = ref({ partTypes:0, inventoryRecords:0, totalStock:0, totalValue:0, lowStock:0, missingPrice:0, missingReorderPoint:0, unitTotals:[], scopeBreakdown:[] })
const hasRouteScope = route.query.scope || INVENTORY_SCOPE_KEYS.some(key => route.query[key] !== undefined)
const stockUser = getUser()
const canSwitchStockWorkshop = canReadAllStockWorkshops(stockUser)
const defaultWorkshop = defaultInventoryWorkshop(stockUser)
const filterStorageKey = `spare-parts-inventory-filters-v2:${getUser()?.id || 'unknown'}:${defaultWorkshop || 'all'}`
const savedQuery = hasRouteScope ? {} : readStored(filterStorageKey, {})
const query = reactive({ page: 1, pageSize: 20, searchKeyword: '', warehouseAreaName: '', partType: '', stockStatus: '', sort: 'name', lowStock: undefined, ...stockReadScope(stockUser, savedQuery), ...(hasRouteScope ? stockReadScope(stockUser, inventoryScope(route.query)) : {}), workshopCode: initialInventoryWorkshop(stockUser,route.query,savedQuery) })
const returnState = createListViewState({ view:'inventory-v2', user:getUser(), scope:route.query, queryKeys:Object.keys(query) })
const savedView = returnState.read()
const returnedDetailId = router.options.history.state?.inventoryDetailId
if (savedView) {
  const scope = returnedDetailId && savedView.query.workshopCode
    ? { ...route.query, workshopCode: savedView.query.workshopCode }
    : route.query
  Object.assign(query, stockReadScope(stockUser, savedView.query), { workshopCode: initialInventoryWorkshop(stockUser, scope) })
}
if ((savedView?.query?.workshopCode ?? savedQuery.workshopCode) !== query.workshopCode) { query.warehouseAreaName=''; query.page=1 }
if (usesTextPartLocation(query.workshopCode)) {
  query.warehouseAreaName = ''
  if (query.partType === '未填写') query.partType = ''
}
query.page = boundedPage(query.page)
query.pageSize = [20,50,100].includes(Number(query.pageSize)) ? Number(query.pageSize) : 20
let viewAlive = true, initialReadComplete = false, pendingInventoryReads = 0, appliedInventoryQuery = ''
let automaticRead
const hasActiveFilters=computed(()=>Boolean(query.searchKeyword || query.workshopCode!==defaultWorkshop || query.warehouseAreaName || query.partType || query.stockStatus || query.lowStock || query.sort!=='name'))
const stockStatusLabel = computed(() => ({zero:'零库存',low:'需要补充',normal:'库存正常',unconfigured:'订购点未配置'}[query.stockStatus] || '已筛选'))
const typeBreakdownVisible = ref(false)
function scopeType(row,type){ return row.typeSummaries?.find(item=>item.partType===type) || {} }
function quantities(items=[]){ return items.map(item=>`${formatNumber(item.total)}${item.unit}`).join('、') || '—' }
const detailVisible = ref(false)
const currentPart = ref(null)
const desktopDocumentsRoute = computed(() => nativeAndroid ? undefined : partDocumentsRoute(currentPart.value, getUser(), route.fullPath))
const showReserveSettings = computed(() => nativeAndroid && currentPart.value?.workshopCode === 'qu_making')
const reserveEditing = ref(false)
const reserveSaving = ref(false)
const reserveForm = reactive({ maxStock: '', reorderPoint: '' })
const detailShowsWorkshop = computed(() => Boolean(currentPart.value?.workshopName && currentPart.value.workshopCode !== query.workshopCode))
const detailLocation = computed(() => {
  const row = currentPart.value
  if (!row) return { primary: '', secondary: '' }
  if (usesTextPartLocation(row.workshopCode) || row.locationType === 'free_text') return { primary: locationText(row), secondary: '' }
  const shelf = [row.shelf && valueText(row.shelf, '号架'), row.layer && valueText(row.layer, '层'), row.position && sideText(row.position), row.location && valueText(row.location, '号位')].filter(Boolean).join(' · ')
  const code = [row.warehouseAreaName, row.locationCode].filter(Boolean).join(' · ')
  return { primary: code || shelf || '未设置库位', secondary: code ? shelf : '' }
})
const detailShowsCountStatus = computed(() => currentPart.value && (!usesTextPartLocation(currentPart.value.workshopCode) || currentPart.value.lastInventoryDate))
function fillDetailRows(fields) {
  const layout = []
  let unpaired
  for (const field of fields) {
    const cell = [...field]
    if (cell[2]) {
      if (unpaired) unpaired[2] = true
      unpaired = undefined
    } else {
      unpaired = unpaired ? undefined : cell
    }
    layout.push(cell)
  }
  if (unpaired) unpaired[2] = true
  return layout
}
const desktopLocationFields = computed(() => {
  const row = currentPart.value
  if (!row) return []
  const usesArea = !usesTextPartLocation(row.workshopCode)
  const location = locationText(row)
  return fillDetailRows([
    usesArea && row.warehouseAreaName && ['货区', row.warehouseAreaName],
    detailShowsWorkshop.value && ['所属车间', row.workshopName],
    location && [usesArea && row.locationCode ? '库位编码' : '存放位置', usesArea ? row.locationCode || row.locationNote || location : location, true],
    usesArea && row.shelf && ['货架', valueText(row.shelf, '号')],
    usesArea && row.layer && ['层数', valueText(row.layer, '层')],
    usesArea && row.position && ['方位', sideText(row.position)],
    usesArea && row.location != null && ['货位', row.location]
  ].filter(Boolean))
})
const detailMaterialFields = computed(() => {
  if (!currentPart.value) return []
  const row = currentPart.value
  const fields = [
    ['规格型号', row.spec, true],
    ['用途', row.usageDescription, true],
    ['备件类型', row.partType],
    [usesTextPartLocation(row.workshopCode) ? '订购值' : '订购点', showReserveSettings.value ? null : row.reorderPoint],
    ['最高储备', showReserveSettings.value ? null : row.maxStock],
    ['不含税单价', showPartPrice(row) ? row.price + ' 元' : null],
    ['最近盘点', row.lastInventoryDate],
    ['备注', row.remark, true]
  ].filter(([, value]) => value != null && String(value).trim() !== '')
  if (detailShowsCountStatus.value) fields.push(['盘点状态', row.inventoryStatus || '未盘点'])
  return nativeAndroid ? fields : fillDetailRows(fields)
})
const stockVisible = ref(false)
const stockPart = ref(null)
const stockSubmitting = ref(false)
const stockError=ref(''), movementReasonsLoading=ref(false), movementReasonsError=ref('')
let stockBaseline=''
let stockFromDetail=false
const stockForm = reactive({ type: 'in', quantity: 1, reasonCode: '', reasonDetail: '', recipient: '' })
const movementReasons = ref({ in: [], out: [] })
const selectedRows = ref([])
const inventoryTable = ref(null)
const selectingAll = ref(false)
const exporting = ref(false)
const selectablePageRows = computed(() => list.value.filter(row => canEditWorkshop(row.workshopCode)))
const allFilteredSelected = computed(() => total.value > 0 && selectedRows.value.length >= total.value)
let selectAllToken = 0, syncingSelection = false
function onSelectionChange(rows) { if (!syncingSelection) selectedRows.value = rows }
function toggleCurrentPage(value) {
  syncingSelection = true
  for (const row of selectablePageRows.value) inventoryTable.value?.toggleRowSelection(row, value)
  syncingSelection = false
  selectedRows.value = value ? [...new Map([...selectedRows.value, ...selectablePageRows.value].map(row => [row._id, row])).values()] : selectedRows.value.filter(row => !selectablePageRows.value.some(item => item._id === row._id))
}
async function selectAllFiltered() {
  const token = ++selectAllToken
  const filters = { ...query }
  selectingAll.value = true
  try {
    const rows = await collectFilteredParts(getParts, filters, row => canEditWorkshop(row.workshopCode), () => token === selectAllToken)
    if (!rows) return
    syncingSelection = true
    inventoryTable.value?.clearSelection()
    for (const row of rows) inventoryTable.value?.toggleRowSelection(row, true)
    selectedRows.value = rows
    if (!rows.length) ElMessage.info('当前筛选没有可操作的备件')
  } catch (error) { ElMessage.warning(error.message || '全选失败，请重试') }
  finally { syncingSelection = false; if (token === selectAllToken) selectingAll.value = false }
}
const deleteVisible = ref(false)
const deleteChecking = ref(false)
const deleteSubmitting = ref(false)
const removingPart = ref(false)
const deletePreview = ref({results:[],eligibleIds:[],eligibleCount:0,blockedCount:0})
const batchVisible = ref(false)
const batchSubmitting = ref(false)
const batchRows = ref([])
const batchForm = reactive({ type: 'out', reasonCode: '', reasonDetail: '', recipient: '' })
const baseColumnOptions = [
  { value: 'spec', label: '规格型号' }, { value: 'partType', label: '备件类型' }, { value: 'model', label: '绑定模型' }, { value: 'workshop', label: '所属车间' },
  { value: 'location', label: '货区 / 库位' }, { value: 'reorderPoint', label: '订购点' }, { value: 'status', label: '库存状态' }
]
const columnOptions = computed(() => baseColumnOptions.map(item =>
  item.value === 'location' && !queryUsesArea.value ? { ...item, label: '存放位置' } : item))
const defaultColumns = ['spec', 'partType', 'location', 'reorderPoint', 'status']
const columnUser = getUser()
const columnOwner = columnUser?.id || columnUser?._id || columnUser?.username
const columnStoragePrefix = columnOwner ? `spare-parts-inventory-columns-v3:${encodeURIComponent(columnOwner)}` : ''
const areaColumnKey = columnStoragePrefix && `${columnStoragePrefix}:area`
const textLocationColumnKey = columnStoragePrefix && `${columnStoragePrefix}:text`
function normalizeColumns(columns) {
  return baseColumnOptions.map(item => item.value).filter(value => columns.includes(value))
}
function readColumns(key) {
  const saved = key ? readStored(key, null) : null
  return Array.isArray(saved) ? normalizeColumns(saved) : [...defaultColumns]
}
const areaColumns = ref(readColumns(areaColumnKey))
const textLocationColumns = ref(readColumns(textLocationColumnKey))
const visibleColumns = computed({
  get: () => queryUsesArea.value ? areaColumns.value : textLocationColumns.value,
  set: value => {
    const [selection, key] = queryUsesArea.value ? [areaColumns, areaColumnKey] : [textLocationColumns, textLocationColumnKey]
    selection.value = normalizeColumns(value)
    if (key) {
      try { window.localStorage.setItem(key, JSON.stringify(selection.value)) } catch { /* The current view still uses the selected columns. */ }
    }
  }
})
const columnConfigVisible=ref(false)
const canEditAny = !nativeAndroid && canEditAnyWorkshop()
const bindingVisible=ref(false), bindingTarget=ref(null), bindingId=ref(null), bindingSaving=ref(false)
function canBindModel(row){ if(nativeAndroid || !row || !canEditAnyWorkshop())return false;const scopes=String(row.assetWorkshopCodes || row.workshopCode || '').split(',').filter(Boolean);return scopes.length>0 && scopes.every(canEditWorkshop) }
function openBinding(row){if(!canBindModel(row))return;bindingTarget.value=row;bindingId.value=row.categoryModelId ? Number(row.categoryModelId) : null;bindingVisible.value=true}
async function saveBinding(){bindingSaving.value=true;try{await batchAssignPartCategoryModel({partIds:[bindingTarget.value.partId],categoryModelId:bindingId.value});const result=await getPart(bindingTarget.value._id);currentPart.value=result.data;bindingVisible.value=false;ElMessage.success('模型绑定已保存');await refreshAll()}finally{bindingSaving.value=false}}
const createVisible = ref(false)
const createSubmitting = ref(false)
const importVisible = ref(false)
const importSubmitting = ref(false)
const importPreviewing = ref(false)
const importBusy = computed(() => importSubmitting.value || importPreviewing.value)
const importRole = getUser()?.role
const importIsAdmin = importRole === 'admin'
const importAssignedWorkshop = canEditAny && !importIsAdmin ? importRole : ''
const templateDownloading = ref(false)
const errorReportDownloading = ref(false)
const importWorkshopCode = ref('')
const importFile = ref(null)
const importPreview = ref(null)
const importUploadRef = ref(null)
const createModelMode = ref('public')
const createLocation = ref(emptyPartLocation())
const createForm = reactive({ workshopCode:'', materialCode:'', materialDesc:'', modelId:null, spec:'', partType:'', unit:'个', totalStock:0, warehouseAreaName:'', locationCode:'', locationNote:'', reorderPoint:null, maxStock:null, price:null, usageDescription:'', remark:'' })
const editVisible = ref(false)
const editSubmitting = ref(false)
const editTarget = ref(null)
const editForm = reactive({ workshopCode:'', materialCode:'', materialDesc:'', modelId:null, spec:'', partType:'', brand:'', unit:'个', warehouseAreaName:'', locationCode:'', locationNote:'', reorderPoint:null, maxStock:null, price:null, usageDescription:'', remark:'' })
let listRequestToken = 0
const editableWorkshops = computed(() => workshops.value.filter(item => canEditWorkshop(item.code)))
const currentReasonOptions = computed(() => movementReasons.value[stockForm.type] || [])
const batchReasonOptions = computed(() => movementReasons.value[batchForm.type] || [])
const queryUsesArea = computed(() => !usesTextPartLocation(query.workshopCode))
const showPartTypeFilter = computed(() => queryUsesArea.value || partTypes.value.length > 0)
const detailShowsModel = ref(false)
const createUsesArea = computed(() => createForm.workshopCode !== 'qu_making')
const editUsesArea = computed(() => editForm.workshopCode !== 'qu_making')
const unitSummary = computed(() => (dashboard.value.unitTotals||[]).map(item=>`${formatNumber(item.total)}${item.unit}`).join('、') || '库存数量按单位独立统计')


function formatNumber(value) { return new Intl.NumberFormat('zh-CN',{maximumFractionDigits:4}).format(Number(value) || 0) }
function formatCurrency(value) { return new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY',maximumFractionDigits:2}).format(Number(value)||0) }
function columnVisible(value) { return visibleColumns.value.includes(value) }
function isLow(row) { return row.reorderPoint != null && Number(row.totalStock) <= Number(row.reorderPoint) }
const inventoryHealth = stockHealth
function stockQuantityLabel(row){return ({zero:'库存量为零',low:'库存量不足',normal:'库存量充足',unconfigured:'订购点未配置'})[inventoryHealth(row).key]}
function valueText(value, suffix) { return value === null || value === undefined || value === '' ? '-' : `${value}${suffix}` }
function locationText(row) {
  if (usesTextPartLocation(row.workshopCode)) return textPartLocation(row)
  if (row.locationType === 'free_text') return [row.warehouseAreaName, row.locationNote].filter(Boolean).join(' · ') || '位置待确认'
  if (row.locationCode) return `${row.warehouseAreaName || '未指定'} · ${row.locationCode}`
  const bits = [row.warehouseAreaName, valueText(row.shelf, '号架'), valueText(row.layer, '层')].filter(value => value && value !== '-')
  return bits.join(' · ') || '未设置库位'
}
function inventoryTag(status) { return status === '已完成' ? 'success' : 'info' }
function sideText(value) { return String(value) === '1' ? '东侧' : String(value) === '2' ? '西侧' : '-' }
function workshopName(code) { return workshops.value.find(item => item.code === code)?.name || ({raw_grain:'原粮车间',qu_making:'制曲车间',brewing:'酿酒车间'})[code] || code || '未分车间' }

async function trackInventoryRead(request) {
  pendingInventoryReads++
  try {
    return await request()
  } finally {
    pendingInventoryReads--
  }
}

async function load() {
  automaticRead?.abort()
  const token = ++listRequestToken
  const requestedQuery = { ...query }
  appliedInventoryQuery = JSON.stringify(requestedQuery)
  loading.value = true
  loadError.value = ''
  try {
    const result = await trackInventoryRead(() => getParts(requestedQuery))
    if (token !== listRequestToken) return
    const lastPage = Math.max(1, Math.ceil((Number(result.total) || 0) / query.pageSize))
    if (query.page > lastPage) { query.page = lastPage; return load() }
    list.value = result.data || []
    total.value = Number(result.total) || 0
  } catch (error) {
    if (token === listRequestToken) loadError.value = error.response?.data?.msg || '请检查网络连接后重试'
    throw error
  } finally {
    if (token === listRequestToken) loading.value = false
  }
}

let filterRequestToken = 0
async function loadFilters() {
  const token = ++filterRequestToken
  const requestedWorkshop = query.workshopCode
  const result = await getFilters({ workshopCode: requestedWorkshop || undefined })
  if (token !== filterRequestToken || requestedWorkshop !== query.workshopCode) return
  areas.value = result.data?.areas || []
  const types = result.data?.partTypes || []
  partTypes.value = usesTextPartLocation(requestedWorkshop) ? types.filter(type => type && type !== '未填写') : types
  workshops.value = result.data?.workshops || []
}

let dashboardToken=0
async function loadDashboard() {
  const token=++dashboardToken
  const result=await trackInventoryRead(()=>getDashboard({...query}))
  if(token!==dashboardToken)return
  dashboard.value=result.data?.dashboard||dashboard.value
}

async function loadOperationOptions() {
  if (!canEditAnyWorkshop() || movementReasonsLoading.value) return
  movementReasonsLoading.value = true
  movementReasonsError.value = ''
  try {
    const reasons = await getMovementReasons()
    movementReasons.value = reasons.data || { in: [], out: [] }
  } catch { movementReasonsError.value = '出入库原因读取失败，请重试后填写。' }
  finally { movementReasonsLoading.value = false }
}

async function refreshAll() {
  await Promise.allSettled([load(), loadDashboard(), trackInventoryRead(loadFilters)])
}
useAppPullRefresh(refreshAll,{blocked:()=>loading.value||detailVisible.value||stockVisible.value||createVisible.value||editVisible.value||importVisible.value||bindingVisible.value||batchVisible.value||deleteVisible.value})

function canRefreshInventory() {
  return viewAlive && initialReadComplete && Boolean(initialViewToken) && getToken() === initialViewToken
    && document.visibilityState === 'visible' && route.path === '/inventory'
    && !loading.value && !pendingInventoryReads && appliedInventoryQuery === JSON.stringify(query)
    && !selectedRows.value.length && !selectingAll.value && !syncingSelection && !exporting.value
    && ![detailVisible, stockVisible, createVisible, editVisible, importVisible, bindingVisible, batchVisible,
      deleteVisible, columnConfigVisible, typeBreakdownVisible, reserveEditing, reserveSaving, stockSubmitting,
      createSubmitting, editSubmitting, importSubmitting, importPreviewing, bindingSaving, batchSubmitting,
      deleteSubmitting, deleteChecking, removingPart, movementReasonsLoading, templateDownloading, errorReportDownloading]
      .some(flag => flag.value)
}

async function refreshVisibleInventory() {
  const requestedQuery = { ...query }
  const listToken = listRequestToken
  const metricsToken = dashboardToken
  const controller = new AbortController()
  automaticRead = controller
  const options = { signal: controller.signal, silentError: true }
  const current = () => !controller.signal.aborted && canRefreshInventory()
    && listToken === listRequestToken && metricsToken === dashboardToken
  try {
    const [parts, metrics] = await Promise.allSettled([
      getParts(requestedQuery, options),
      getDashboard(requestedQuery, options)
    ])
    if (!current() || parts.status !== 'fulfilled' || metrics.status !== 'fulfilled') return
    const updatedDashboard = metrics.value.data?.dashboard
    let latestParts = parts.value
    let updatedTotal = Number(latestParts.total)
    if (!Number.isSafeInteger(updatedTotal) || updatedTotal < 0 || !updatedDashboard) return
    let page = requestedQuery.page
    const lastPage = () => Math.max(1, Math.ceil(updatedTotal / requestedQuery.pageSize))
    if (page > lastPage()) {
      page = lastPage()
      latestParts = await getParts({ ...requestedQuery, page }, options)
      if (!current()) return
      updatedTotal = Number(latestParts.total)
    }
    if (!Array.isArray(latestParts.data) || !Number.isSafeInteger(updatedTotal) || updatedTotal < 0 || page > lastPage()) return
    query.page = page
    appliedInventoryQuery = JSON.stringify(query)
    list.value = latestParts.data
    total.value = updatedTotal
    dashboard.value = updatedDashboard
    loadError.value = ''
  } finally {
    automaticRead = undefined
  }
}

useVisiblePageRefresh(refreshVisibleInventory, { enabled: !nativeAndroid, canRefresh: canRefreshInventory, intervalMs: 15000 })

function search() { if (!query.workshopCode) query.workshopCode=defaultWorkshop; if (query.stockStatus) query.lowStock = undefined; query.page = 1; clearSelection(); void refreshAll() }
function workshopChanged(){
  if(!query.workshopCode)query.workshopCode=defaultWorkshop
  query.warehouseAreaName=''
  query.partType=''
  areas.value=[]
  partTypes.value=[]
  search()
}
function resetFilters() {
  Object.assign(query, { page: 1, searchKeyword: '', workshopCode: defaultWorkshop, warehouseAreaName: '', partType: '', stockStatus: '', sort: 'name', lowStock: undefined })
  clearSelection()
  void refreshAll()
}
function showLowStock() { query.lowStock = '1'; query.stockStatus = ''; query.sort = 'stockAsc'; search() }
function clearLowStock() { query.lowStock = undefined; query.sort = 'name'; search() }
function goStatistics(partType) { goScoped('/statistics',partType?{partType}:{}) }
function openDetail(row, showModel = false) {
  reserveEditing.value = false
  detailShowsModel.value = showModel
  currentPart.value = row
  detailVisible.value = true
}
function editReserve() {
  reserveForm.maxStock = currentPart.value.maxStock ?? ''
  reserveForm.reorderPoint = currentPart.value.reorderPoint ?? ''
  reserveEditing.value = true
}
async function saveReserve() {
  const part = currentPart.value
  if (!reserveEditing.value || reserveSaving.value || !showReserveSettings.value || !canEditWorkshop(part?.workshopCode)) return
  reserveSaving.value = true
  try {
    const result = await updatePart(part._id, {
      maxStock: reserveForm.maxStock === '' ? null : reserveForm.maxStock,
      reorderPoint: reserveForm.reorderPoint === '' ? null : reserveForm.reorderPoint
    })
    if (!viewAlive) return
    if (currentPart.value?._id === part._id) {
      currentPart.value = { ...currentPart.value, maxStock: result.data.maxStock, reorderPoint: result.data.reorderPoint }
      reserveEditing.value = false
    }
    ElMessage.success(result.msg || '储备设置已保存')
    await refreshAll()
  } catch {
    // The request layer displays the error. Keep the fields available for retry.
  } finally { reserveSaving.value = false }
}
async function openLinkedPart(id=route.query.inventoryId){if(typeof id!=='string'||!/^\d+$/.test(id))return;try{const result=await trackInventoryRead(()=>getPart(id));if(viewAlive&&route.path==='/inventory'&&result.data)openDetail(result.data)}catch{if(viewAlive)ElMessage.warning('引用的库存记录不存在或已停用')}}
function locationAction(row) {
  if (usesTextPartLocation(row.workshopCode)) return displayedPartModel(row).trim() ? '3D模型' : ''
  return '3D定位'
}
function locate3d(row) { if(usesTextPartLocation(row.workshopCode)) { if (locationAction(row)) openDetail(row, true); return } router.push({ path: '/warehouse-3d', query: { partId: row._id, workshopCode: row.workshopCode } }) }
function goScoped(path, extra={}) { router.push({ path, query: inventoryRouteQuery(query,extra) }) }
function goReplenishment() { goScoped('/replenishment') }

function defaultEditableWorkshop() {
  return query.workshopCode && canEditWorkshop(query.workshopCode) ? query.workshopCode : (editableWorkshops.value[0]?.code || '')
}
function openCreate() {
  const workshopCode = defaultEditableWorkshop()
  createModelMode.value=usesTextPartLocation(workshopCode)?'unbound':'public'
  createLocation.value=emptyPartLocation()
  Object.assign(createForm, { workshopCode, materialCode:'', materialDesc:'', modelId:null, spec:'', partType:'', unit:'个', totalStock:0, warehouseAreaName:'', locationCode:'', locationNote:'', reorderPoint:null, maxStock:null, price:null, usageDescription:'', remark:'' })
  createVisible.value = true
}
async function submitCreate() {
  if (!createForm.workshopCode || !createForm.materialCode.trim() || !createForm.materialDesc.trim() || (createUsesArea.value && !createForm.warehouseAreaName.trim())) return ElMessage.warning(`请完整填写车间、物料编码、物料名称${createUsesArea.value?'和货区':''}`)
  if (!createForm.unit.trim()) return ElMessage.warning('请填写单位')
  if (createModelMode.value==='bound' && !createForm.modelId) return ElMessage.warning(createUsesArea.value?'请选择要关联的3D模型，或改用公共模型':'请选择要关联的3D模型，或选择未绑定模型')
  let location
  try { location=locationEntryPayload(createLocation.value,createForm.workshopCode) } catch(error) { return ElMessage.warning(error.message) }
  createSubmitting.value = true
  try { await createPart({ ...createForm, unit:createUsesArea.value?createForm.unit:'个', modelId:createModelMode.value==='bound' ? createForm.modelId : undefined, ...location }); ElMessage.success('备件已新增'); createVisible.value=false; query.workshopCode=createForm.workshopCode; await refreshAll() } finally { createSubmitting.value=false }
}
function openEdit(row) {
  if (!canEditWorkshop(row.workshopCode)) return ElMessage.warning('当前账号只能编辑所属车间备件')
  editTarget.value = row
  Object.assign(editForm, {
    workshopCode:row.workshopCode, materialCode:row.materialCode||'', materialDesc:row.materialDesc||'',
    modelId:row.categoryModelId ? Number(row.categoryModelId) : null, spec:row.spec||'', partType:row.partType||'', brand:row.brand||'', unit:row.unit||'个',
    warehouseAreaName:row.warehouseAreaName||'', locationCode:row.locationType==='free_text'?'':(row.locationCode||''),
    locationNote:row.locationNote||'', reorderPoint:row.reorderPoint ?? null, maxStock:row.maxStock ?? null,
    price:row.price ?? null, usageDescription:row.usageDescription||'', remark:row.remark||''
  })
  detailVisible.value = false
  editVisible.value = true
}
async function submitEdit() {
  if (!editTarget.value || !editForm.materialCode.trim() || !editForm.materialDesc.trim() || (editUsesArea.value && !editForm.warehouseAreaName.trim())) return ElMessage.warning(`请完整填写物料编码、物料名称${editUsesArea.value?'和货区':''}`)
  if (editForm.locationCode && !/^\d{6}$/.test(editForm.locationCode)) return ElMessage.warning('六位库位码必须是6位数字')
  editSubmitting.value=true
  try {
    const result=await updatePart(editTarget.value._id,{...editForm,locationType:editUsesArea.value&&editForm.locationCode?'shelf':'free_text'})
    ElMessage.success(result.msg||'备件信息已保存')
    editVisible.value=false
    if(currentPart.value?._id===editTarget.value._id)currentPart.value=result.data
    await refreshAll()
  } finally { editSubmitting.value=false }
}
async function removePart(row) {
  if (removingPart.value) return
  removingPart.value = true
  try {
    try {
      await ElMessageBox.confirm(`确认删除“${row.materialCode} ${row.materialDesc}”吗？仅零库存的备件可以删除；历史流水会保留。`,'删除备件',{type:'warning',confirmButtonText:'确认删除'})
    } catch { return }
    try { await deletePart(row._id) } catch(error) {
      const reason=error.response?.data?.details?.results?.find(item=>!item.canDelete)?.reason
      if(reason)ElMessage.warning(reason)
      return
    }
    ElMessage.success('备件已从一览中删除，历史流水已保留')
    if(currentPart.value?._id===row._id){detailVisible.value=false;currentPart.value=null}
    clearSelection()
    await refreshAll()
  } finally {
    removingPart.value = false
  }
}
function clearSelection(){selectAllToken++;selectingAll.value=false;inventoryTable.value?.clearSelection();selectedRows.value=[]}
async function openBatchDelete(){
  if(!selectedRows.value.length)return
  if(selectedRows.value.length>200)return ElMessage.warning('每次最多删除200条备件，请减少选择')
  deleteChecking.value=true
  try{const result=await batchDeleteParts(selectedRows.value.map(row=>row._id),true);deletePreview.value=result.data;deleteVisible.value=true}finally{deleteChecking.value=false}
}
async function submitBatchDelete(){
  const ids=[...deletePreview.value.eligibleIds]
  if(!ids.length||deleteSubmitting.value)return
  deleteSubmitting.value=true
  try{
    const result=await batchDeleteParts(ids)
    ElMessage.success(result.msg);deleteVisible.value=false
    if(ids.includes(currentPart.value?._id)){detailVisible.value=false;currentPart.value=null}
    clearSelection();await refreshAll()
  }catch(error){
    if(error.response?.data?.details?.results)deletePreview.value=error.response.data.details
  }finally{deleteSubmitting.value=false}
}
function canImportInCurrentSession() {
  return viewAlive && canEditAny && Boolean(initialViewToken) && getToken() === initialViewToken && getUser()?.role === importRole
}
function openImport() {
  if (!canImportInCurrentSession()) return ElMessage.warning('当前账号没有导入备件的权限')
  importWorkshopCode.value = importAssignedWorkshop
  clearImportFile()
  importUploadRef.value?.clearFiles()
  importVisible.value = true
}
function handleImportFile(file) { importFile.value=file.raw || null; importPreview.value=null }
function clearImportFile() { importFile.value=null; importPreview.value=null }
function importTarget() {
  if (!importVisible.value || !canImportInCurrentSession()) return ''
  const code = importWorkshopCode.value
  if (!code || !canEditWorkshop(code)) return ''
  return importIsAdmin || code === importAssignedWorkshop ? code : ''
}
function importFormData(workshopCode, file) {
  const formData = new FormData()
  formData.append('workshopCode', workshopCode)
  formData.append('file', file)
  return formData
}
function saveBlob(blob, name) { const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();URL.revokeObjectURL(url) }
async function exportCurrent() { exporting.value=true; try { const blob=await exportParts({ ...query, page: undefined, pageSize: undefined }); saveBlob(blob, `备件台账-${new Date().toISOString().slice(0,10)}.xlsx`); ElMessage.success(`已导出 ${total.value} 条当前筛选结果`) } finally { exporting.value=false } }
async function downloadImportTemplate() {
  const workshopCode = importTarget()
  if (!workshopCode) return ElMessage.warning('请先选择导入车间')
  templateDownloading.value = true
  try {
    const blob = await downloadPartsImportTemplate(workshopCode)
    if (canImportInCurrentSession()) saveBlob(blob, `${workshopName(workshopCode)}备件导入模板.xlsx`)
  } finally { templateDownloading.value = false }
}
async function previewImport() {
  if (importBusy.value) return
  const workshopCode = importTarget(), file = importFile.value
  if (!workshopCode || !file) return ElMessage.warning('请选择导入车间和 .xlsx 台账文件')
  importPreviewing.value = true
  importPreview.value = null
  try {
    const result = await previewPartsImport(importFormData(workshopCode, file))
    if (importTarget() !== workshopCode || importFile.value !== file) return
    if (result.data?.workshopCode !== workshopCode) return ElMessage.error('校验结果与目标车间不一致，请重新校验')
    importPreview.value = { ...result.data, file }
    ElMessage[result.data.errorCount ? 'warning' : 'success'](result.msg)
  } catch {
    // The API client already displays the request error.
  } finally { importPreviewing.value = false }
}
async function downloadImportErrorReport() {
  const workshopCode = importTarget(), file = importFile.value, preview = importPreview.value
  if (!workshopCode || !file || !preview?.errorCount || preview.workshopCode !== workshopCode || preview.file !== file) return ElMessage.warning('请先校验存在问题的台账')
  errorReportDownloading.value = true
  try {
    const blob = await downloadPartsImportErrorReport(importFormData(workshopCode, file))
    if (canImportInCurrentSession()) saveBlob(blob, `${workshopName(workshopCode)}备件导入错误修正表.xlsx`)
  } finally { errorReportDownloading.value = false }
}
async function submitImport() {
  if (importBusy.value) return
  const workshopCode = importTarget(), file = importFile.value, preview = importPreview.value
  if (!workshopCode || !file) return ElMessage.warning('请选择导入车间和 .xlsx 台账文件')
  if (!preview || preview.errorCount || preview.workshopCode !== workshopCode || preview.file !== file) return ElMessage.warning('请先按目标车间校验文件并修正全部问题')
  importSubmitting.value = true
  try {
    const result = await importParts(importFormData(workshopCode, file))
    if (!canImportInCurrentSession()) return
    ElMessage.success(`${workshopName(workshopCode)} · ${result.msg || '导入完成'}`)
    importVisible.value = false
    if (query.workshopCode === workshopCode) await refreshAll()
    else {
      query.workshopCode = workshopCode
      workshopChanged()
    }
  } finally { importSubmitting.value = false }
}
function openStock(row, fromDetail = false) {
  if (!canEditWorkshop(row.workshopCode)) return ElMessage.warning('当前账号只能调整所属车间库存')
  if (loading.value || loadError.value) return ElMessage.warning('请先刷新库存，再进行出入库操作')
  stockPart.value = row
  stockFromDetail = fromDetail
  if (fromDetail) detailVisible.value = false
  Object.assign(stockForm, { type: 'in', quantity: 1, reasonCode: '', reasonDetail: '', recipient: '' })
  stockError.value='';stockBaseline=JSON.stringify(stockForm)
  stockVisible.value = true
  if(!currentReasonOptions.value.length)void loadOperationOptions()
}
function finishStock(row = stockPart.value) {
  stockVisible.value = false
  if (stockFromDetail && viewAlive && row) openDetail(row, detailShowsModel.value)
  stockFromDetail = false
}
async function closeStock(done, restoreDetail = true) {
  if(stockSubmitting.value)return
  if(stockVisible.value&&JSON.stringify(stockForm)!==stockBaseline)try{await ElMessageBox.confirm('出入库内容尚未提交，确定放弃吗？','放弃填写',{confirmButtonText:'放弃',cancelButtonText:'继续填写'})}catch{return}
  if (!restoreDetail) stockFromDetail = false
  finishStock()
  if(typeof done==='function')done()
}
async function submitStock() {
  if (!stockPart.value || stockSubmitting.value) return
  stockError.value=''
  if(movementReasonsLoading.value||movementReasonsError.value)return ElMessage.warning('请等待原因分类加载完成，或重试原因分类')
  let quantity
  try { quantity = parseStockQuantity(stockForm.quantity, { available: stockForm.type === 'out' ? stockPart.value.totalStock : undefined }) }
  catch (error) { return ElMessage.warning(error.message) }
  if (!stockForm.reasonCode) return ElMessage.warning('请选择出入库原因')
  const action = stockForm.type === 'in' ? '入库' : '出库',targetId=stockPart.value._id,payload={...stockForm,quantity}
  stockSubmitting.value = true
  try {
    try { await ElMessageBox.confirm(`确认${action} ${quantity} ${stockPart.value.unit || '个'}？`, `${action}确认`, { type: 'warning' }) } catch { return }
    const result = await updateStock(targetId,payload)
    ElMessage.success(`${action}完成`)
    finishStock(result.data || stockPart.value)
    await Promise.allSettled([load(),loadDashboard()])
  } catch(error) {stockError.value=error.response?.data?.msg||'出入库未能确认成功，填写内容已保留。请核对库存和流水后重试。'}
  finally { stockSubmitting.value = false }
}

function openBatch() {
  batchRows.value = selectedRows.value.map(row => ({ ...row, quantity: 1 }))
  Object.assign(batchForm, { type: 'out', reasonCode: '', reasonDetail: '', recipient: '' })
  batchVisible.value = true
}

async function submitBatch() {
  if (batchSubmitting.value) return
  if (!batchRows.value.length) return ElMessage.warning('请先选择备件')
  if (!batchForm.reasonCode) return ElMessage.warning('请选择批量出入库原因')
  const items = []
  for (const row of batchRows.value) {
    try { items.push({ inventoryId: row._id, quantity: parseStockQuantity(row.quantity, { available: batchForm.type === 'out' ? row.totalStock : undefined }) }) }
    catch (error) { return ElMessage.warning(`${row.materialCode || row.materialDesc}：${error.message}`) }
  }
  try {
    await ElMessageBox.confirm(`确认对 ${items.length} 条库存执行批量${batchForm.type === 'in' ? '入库' : '出库'}？`, '批量操作确认', { type: 'warning' })
  } catch { return }
  batchSubmitting.value = true
  try {
    await batchUpdateStock({ ...batchForm, items })
    ElMessage.success('批量库存操作已完成')
    batchVisible.value = false
    clearSelection()
    await Promise.all([load(),loadDashboard()])
  } finally { batchSubmitting.value = false }
}

watch(query, value => { try { window.localStorage.setItem(filterStorageKey, JSON.stringify({ page: value.page, pageSize: value.pageSize, searchKeyword: value.searchKeyword, workshopCode:value.workshopCode, warehouseAreaName: value.warehouseAreaName, partType:value.partType, stockStatus:value.stockStatus, sort: value.sort, lowStock: value.lowStock })) } catch {} }, { deep: true })
watch(() => stockForm.type, () => { stockForm.reasonCode = '' })
watch(() => batchForm.type, () => { batchForm.reasonCode = '' })
watch(importWorkshopCode, () => { importPreview.value = null }, { flush: 'sync' })
watch(() => createForm.workshopCode, (code, previous) => {
  createForm.warehouseAreaName=''
  if (usesTextPartLocation(code)) {
    createForm.locationCode=''
    createForm.unit='个'
    createForm.modelId=null
    createModelMode.value='unbound'
  } else if (usesTextPartLocation(previous)) {
    createForm.modelId=null
    createModelMode.value='public'
  }
})
watch(()=>route.query.inventoryId,id=>openLinkedPart(id))
function saveInventoryView(){returnState.save({query:{...query},selectedIds:selectedRows.value.map(row=>row._id),scrollTop:window.scrollY})}
async function restoreInventoryView(){
  if (!savedView || loadError.value || !viewAlive) return
  const signature=JSON.stringify(query), token=++selectAllToken
  if (savedView.selectedIds.length) {
    try {
      const latest=await collectFilteredParts(getParts,{...query},row=>canEditWorkshop(row.workshopCode),()=>viewAlive && token===selectAllToken && signature===JSON.stringify(query))
      if (!latest) return
      const rows=selectedRowsFromIds(savedView.selectedIds,latest)
      syncingSelection=true
      await nextTick()
      inventoryTable.value?.clearSelection()
      for(const row of rows) inventoryTable.value?.toggleRowSelection(row,true)
      selectedRows.value=rows
    } catch { ElMessage.warning('原勾选未能恢复，请核对后重新选择') }
    finally { syncingSelection=false }
  }
  await nextTick()
  if(viewAlive && token===selectAllToken && signature===JSON.stringify(query)) requestAnimationFrame(()=>{if(viewAlive)window.scrollTo({top:savedView.scrollTop,behavior:'instant'})})
}
onBeforeRouteLeave(async to => {
  if(stockVisible.value){await closeStock(undefined, false);if(stockVisible.value)return false}
  if(to.path==='/knowledge' && to.query.library==='parts' && detailVisible.value && currentPart.value?._id){
    router.options.history.replace(route.fullPath,{inventoryDetailId:String(currentPart.value._id)})
  }
  saveInventoryView()
})
watch(detailVisible,visible=>{
  if(!visible && route.path==='/inventory' && router.options.history.state.inventoryDetailId){
    router.options.history.replace(route.fullPath,{inventoryDetailId:null})
  }
})
window.addEventListener('pagehide',saveInventoryView)
onBeforeUnmount(()=>{viewAlive=false;automaticRead?.abort();selectAllToken++;listRequestToken++;window.removeEventListener('pagehide',saveInventoryView)})
onMounted(async () => {
  await Promise.allSettled([refreshAll(), loadOperationOptions(), openLinkedPart(returnedDetailId || route.query.inventoryId)])
  await restoreInventoryView()
  initialReadComplete = true
})
</script>

<style scoped>
.table-toolbar{gap:12px;flex-wrap:wrap}.table-actions .el-button+.el-button{margin-left:0}.selection-count{color:var(--primary);font-size:12px;white-space:nowrap}.table-actions{margin-left:auto}.selection-toolbar{display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 16px;background:#eef6ff;border-top:1px solid #d8eaff;border-bottom:1px solid #d8eaff}.selection-toolbar-spacer{flex:1}.selection-toolbar .el-button+.el-button{margin-left:0}
.select-filtered-link{border:0;background:transparent;color:var(--primary);cursor:pointer;font-size:12px;padding:0 4px}.select-filtered-link:disabled{cursor:not-allowed;opacity:.55}.all-selected-label{color:var(--success,#198754);font-size:12px}

.inventory-selection-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 20px;background:var(--brand-soft);border-bottom:1px solid var(--line)}.inventory-selection-bar strong{font-size:13px}.inventory-selection-bar strong span{font-size:12px;font-weight:400;color:var(--muted)}.inventory-selection-bar>div{display:flex;flex-wrap:wrap;gap:6px}.inventory-selection-bar .el-button+.el-button{margin-left:0}.delete-summary{line-height:1.7}.deletion-allowed{color:var(--success)}.deletion-blocked{color:var(--danger);white-space:normal}.inventory-detail-dialog .detail-card{width:100%;max-height:none;box-shadow:none;border:0;border-radius:0;overflow:visible}.detail-card-footer{flex-wrap:wrap}:global(.inventory-detail-dialog){display:flex;flex-direction:column;max-height:calc(100dvh - 40px);padding:0!important;border-radius:16px;overflow:hidden}:global(.inventory-detail-dialog .el-dialog__header){padding:16px 22px!important;height:auto;overflow:visible;margin:0;flex:none}:global(.inventory-detail-dialog .el-dialog__body){padding:0}@media(max-width:680px){.inventory-selection-bar{align-items:flex-start;flex-direction:column}.part-form-grid{grid-template-columns:1fr}.part-form-grid .span-2{grid-column:auto}}
.inventory-metric-grid{grid-template-columns:repeat(auto-fit,minmax(210px,1fr))}.metric-card:is(button){width:100%;color:inherit;font:inherit;text-align:left;cursor:pointer}.metric-card.is-quality{border-top-color:#7a8798}.metric-card.is-quality .metric-icon{color:#536171;background:#f1f3f5}.filter-row{grid-template-columns:minmax(135px,.7fr) minmax(300px,1.65fr) minmax(175px,.85fr) minmax(165px,.8fr) auto;align-items:end}.filter-actions{display:flex;gap:8px;white-space:nowrap}.table-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.column-picker strong{display:block;margin-bottom:8px}.column-picker .el-checkbox-group{display:grid}.stock-meta-grid,.part-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}.part-form-grid{margin-top:16px}.part-form-grid .span-2{grid-column:1/-1}.detail-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}.table-filter-head{display:flex;align-items:center;gap:5px}.table-filter-head.is-center{justify-content:center}.header-filter-button{display:inline-grid;place-items:center;padding:2px;border:0;background:transparent;color:#a0a8b5;cursor:pointer}.header-filter-button:hover,.header-filter-button.active{color:var(--primary)}
.material-name-cell{display:block;overflow:visible;white-space:normal;overflow-wrap:anywhere;word-break:break-word;color:var(--ink);font-size:13px;line-height:1.55}.material-code-cell{display:block;color:#667085;background:transparent;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11px;white-space:normal;overflow-wrap:anywhere}.material-cell{min-width:0;overflow:hidden;display:flex;align-items:center;gap:8px}.material-cell strong{display:inline-block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink);font-size:13px;flex:1;min-width:0}.material-cell span{display:inline-block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--muted);font-size:11px;flex-shrink:0;max-width:130px}.spec-cell{display:block;color:#4b5563;font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.stock-number{font-size:15px;font-weight:800}.stock-number.is-low{color:var(--danger)}
.inventory-location-value{display:block;color:#374151;line-height:1.55;white-space:normal;word-break:normal;overflow-wrap:anywhere}
:deep(.el-table td.inventory-location-column > .cell){white-space:normal;text-overflow:clip}
.import-workshop-row{width:100%;display:grid;grid-template-columns:1fr auto;gap:10px}.field-hint{display:block;margin-top:6px;color:#7c8798}.import-preview{padding:12px;border:1px solid #b7e4ce;border-radius:12px;background:#f0fbf5}.import-preview.has-errors{border-color:#f2c0c4;background:#fff5f5}.import-preview-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}
:deep(.el-table .cell){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media(max-width:1250px){.filter-row{grid-template-columns:repeat(2,minmax(0,1fr))}.filter-actions{grid-column:span 2;justify-content:flex-end}}@media(max-width:680px){.inventory-metric-grid{grid-template-columns:1fr}.filter-row{grid-template-columns:1fr}.filter-actions{grid-column:auto}.stock-meta-grid{grid-template-columns:1fr}.detail-actions .el-button{flex:1}.import-workshop-row{grid-template-columns:1fr}}
.inventory-type-links{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}.inventory-type-links button{padding:8px 12px;border:1px solid #e0e5ed;border-radius:8px;color:#334155;background:#fff;cursor:pointer;font:inherit;font-size:13px}.inventory-type-links span{margin-left:8px;color:#a51c26}.inventory-type-links button:hover{border-color:#a51c26}
:deep(.scope-breakdown-table .cell){white-space:normal;overflow-wrap:anywhere;line-height:1.6}
.scope-dialog-note{margin:0;color:#667085;line-height:1.7;font-size:13px}.scope-dialog-total{display:flex;gap:20px;flex-wrap:wrap;padding:12px 0 18px;color:#667085;font-size:13px}.scope-dialog-total strong{color:#9d1822}.scope-missing{display:block;margin-top:4px;color:#b45309}

.detail-card .detail-heading{flex:1;min-width:0}
.detail-card .detail-heading h2{font-size:19px;line-height:1.5;overflow-wrap:anywhere}
.detail-card .detail-heading p{overflow-wrap:anywhere}
.detail-card .detail-stock{flex:0 0 auto;min-width:100px;white-space:nowrap}
.detail-card .detail-stock strong{font-size:28px;line-height:1.4}
.detail-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0;border-top:1px solid var(--line);border-left:1px solid var(--line)}
.detail-field{display:grid;grid-template-columns:100px minmax(0,1fr);min-width:0;border-right:1px solid var(--line);border-bottom:1px solid var(--line)}
.detail-field-wide{grid-column:1/-1}
.detail-field dt,.detail-field dd{margin:0;padding:12px;line-height:1.65;overflow-wrap:anywhere}
.detail-field dt{background:#f5f7fa;font-weight:600;border-right:1px solid var(--line)}
.detail-field dd{white-space:pre-wrap;min-width:0}
.compact-detail-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 12px;margin:4px 0 0}
.compact-detail-fields>div{display:flex;align-items:baseline;min-width:0;gap:7px;font-size:13px;line-height:1.45}
.compact-detail-fields dt{color:#586b7d;flex:none}
.compact-detail-fields dd{min-width:0;margin:0;color:#23374a;white-space:pre-wrap;overflow-wrap:anywhere}
.compact-detail-fields small{display:block;margin-top:2px;color:#586b7d;font-size:12px}
.detail-stock-action{min-height:44px;padding:0 6px;border:0;background:none;border-radius:6px;color:#96314a;font:inherit;font-size:13px;font-weight:600;white-space:nowrap;cursor:pointer}
.detail-stock-action:focus-visible,.detail-reserve-form input:focus-visible{outline:2px solid #96314a;outline-offset:2px}
.detail-stock-action:disabled{opacity:.55;cursor:default}
.inventory-dialog-heading .detail-stock-action{margin-inline-start:auto}
.inventory-detail-close{display:grid;place-items:center;flex:none;width:44px;height:44px;padding:0;border:0;border-radius:7px;background:transparent;color:#506579;font-size:20px;cursor:pointer;touch-action:manipulation}
.inventory-detail-close:hover{background:#f2f5f8}
.inventory-detail-close:focus-visible{outline:2px solid #96314a;outline-offset:2px}
.detail-reserve-heading{display:flex;align-items:center;justify-content:space-between;gap:6px}
.detail-reserve-heading h3{margin:0;color:#38566c;font-size:14px}
.detail-reserve-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 10px}
.detail-reserve-form label{display:grid;gap:4px;font-size:13px;color:#354b60}
.detail-reserve-form input{width:100%;min-width:0;min-height:44px;padding:6px 9px;border:1px solid #d7e1e9;border-radius:7px;background:#fff;color:#23374a;font:inherit;font-size:16px}
.detail-reserve-actions{display:flex;justify-content:flex-end;grid-column:1/-1;gap:6px}
.detail-reserve-actions :deep(.el-button){margin:0}
@media(max-width:680px){
.detail-card .detail-hero{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;padding:14px}
.detail-card .detail-heading h2{font-size:16px}
.detail-card .detail-stock{grid-column:1/-1;text-align:left}
.detail-fields{grid-template-columns:minmax(0,1fr)}
.detail-field{grid-template-columns:88px minmax(0,1fr)}
.detail-field dt,.detail-field dd{padding:10px}
}
.summary-scope{font-size:12px;color:var(--muted)}
.inventory-action-heading{display:flex;align-items:center;justify-content:flex-end;gap:6px}
.inventory-row-icon{flex:none;display:inline-grid;place-items:center;width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent;color:#556675;font-size:16px;cursor:pointer}
.inventory-row-icon:hover{background:var(--brand-soft,#f8edef);color:var(--brand-dark,#8a1c32)}
.inventory-row-icon:focus-visible{outline:2px solid var(--brand,#b82340);outline-offset:1px}
.material-name-cell,.spec-cell{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;line-height:1.6}
.spec-cell{font-weight:400;font-size:13px}
.metric-unit-list{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:baseline;margin:12px 0}.metric-unit-list>span{white-space:nowrap}.metric-unit-list strong{font-size:24px;margin-right:4px}
.inventory-dialog-heading{display:flex;align-items:center;justify-content:space-between;gap:16px}.inventory-dialog-heading h2{margin:0;font-size:18px;line-height:1.5}.detail-card-body{overflow:visible}.inventory-row-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px}:deep(.inventory-row-actions .el-button){margin:0;padding:6px;min-height:32px;white-space:nowrap}</style>



<style scoped>
.material-code-cell{font-size:16px;font-weight:600;line-height:1.6;color:#334155}
.ledger-model-section{padding-top:16px;border-top:1px solid #e5eaf0}.ledger-model-section h3{font-size:16px;margin:0 0 10px}.ledger-model-section .binding-picker,.ledger-model-section .el-alert{margin-top:12px}.ledger-form-note,.ledger-dialog-description{font-size:13px;color:#64748b;line-height:1.7}.ledger-template-fields{padding:12px 14px;background:#f5f7fa;border:1px solid #e4e9f0;border-radius:8px;margin:0 0 14px;font-size:13px;line-height:1.8}.ledger-template-fields strong{display:block;color:#334155}.ledger-template-fields span{color:#64748b}.ledger-sample-table{margin-top:16px}.ledger-form :deep(.el-input-number){width:100%}.ledger-form :deep(.el-form-item__label){color:#334155}.ledger-form :deep(.el-input__inner){font-size:15px}.ledger-entry-dialog :deep(.el-dialog__footer){border-top:1px solid #e5eaf0;padding-top:16px;margin-top:18px}.ledger-entry-dialog :deep(.el-dialog__header){border-bottom:1px solid #e5eaf0;padding-bottom:16px}
@media(max-width:680px){.ledger-form{grid-template-columns:1fr}.ledger-form .span-2{grid-column:auto}.ledger-form :deep(.el-form-item){display:block}.ledger-form :deep(.el-form-item__label){width:auto!important;float:none;text-align:left}.ledger-form :deep(.el-form-item__content){margin-left:0!important}.ledger-form :deep(.el-form-item__label){margin-bottom:6px}}
</style>
<style scoped>
.inventory-summary .inventory-metric-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px}
.overview-card{display:flex;flex-direction:column;min-width:0;min-height:150px;padding:16px 18px;border:1px solid #e2e9f1;border-radius:12px;background:#fff;color:#193248;font:inherit;text-align:left;cursor:pointer;transition:border-color .18s,box-shadow .18s}
.overview-card:hover,.inventory-stock-summary:hover{border-color:#a2bed8;box-shadow:0 3px 12px #19324809}
.overview-card:focus-visible,.inventory-stock-summary:focus-visible{outline:2px solid #2f6fae;outline-offset:3px}
.overview-top{display:flex;align-items:center;justify-content:space-between;gap:8px;color:#61758a;font-size:13px}
.overview-icon{display:grid;place-items:center;width:30px;height:30px;border-radius:8px;background:#edf4fb;color:#2f6fae;font-size:17px}
.overview-value{margin:10px 0 16px;font-size:30px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.25;letter-spacing:-.6px;overflow-wrap:anywhere}
.overview-value small{margin-left:6px;font-size:12px;font-weight:400;letter-spacing:0;color:#718096}
.overview-currency{font-size:clamp(21px,2vw,28px)}
.overview-note{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto;color:#7b8999;font-size:11px;line-height:1.6}
.overview-note .el-icon{flex:none;color:#95a7b9}
.overview-alert{border-color:#f0dfcc;background:#fffcf8}.overview-alert .overview-icon{background:#fff0df;color:#c76a21}.overview-alert .overview-value{color:#b8611c}
.overview-quality .overview-icon{background:#f0f3f6;color:#738295}
.inventory-stock-summary{display:flex;align-items:center;gap:22px;width:100%;margin-top:12px;padding:15px 18px;border:1px solid #e2e9f1;border-radius:12px;background:#f8fafc;color:#193248;font:inherit;text-align:left;cursor:pointer}
.stock-summary-heading{display:grid;gap:5px;flex:none}.stock-summary-heading strong{font-size:13px}.stock-summary-heading small{font-size:11px;color:#7b8999}
.stock-unit-grid{display:flex;flex-wrap:wrap;align-items:center;gap:12px 24px;flex:1;min-width:0}.stock-unit{display:flex;align-items:baseline;gap:5px;white-space:nowrap}.stock-unit strong{font-size:22px;font-weight:650;font-variant-numeric:tabular-nums}.stock-unit small{font-size:12px;color:#718096}
.stock-summary-link{display:flex;align-items:center;gap:5px;flex:none;font-size:12px;color:#2f6fae}.stock-empty{font-size:13px;color:#7b8999}
:deep(.inventory-row-actions .el-button.is-link:not(.is-disabled)),:deep(.mobile-part footer .el-button.is-link:not(.is-disabled)){color:var(--primary,#bd182a)!important}
:deep(.inventory-row-actions .el-button.is-link:not(.is-disabled):hover),:deep(.mobile-part footer .el-button.is-link:not(.is-disabled):hover){color:#a11325!important}
@media(max-width:680px){.inventory-summary .inventory-metric-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.overview-card{padding:13px;min-height:142px}.overview-value-card{grid-column:1/-1;grid-row:1}.overview-value{font-size:27px;margin:9px 0 12px}.overview-currency{font-size:28px}.inventory-stock-summary{flex-wrap:wrap;gap:12px;padding:14px}.stock-summary-heading{flex:1}.stock-summary-link{order:1}.stock-unit-grid{flex-basis:100%;order:2;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px 10px}.stock-unit strong{font-size:20px}}
</style>
