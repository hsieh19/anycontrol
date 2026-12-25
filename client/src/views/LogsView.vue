<template>
  <div class="logs-view-container">
    <!-- Top Filter Bar -->
    <div class="filter-bar industrial-card">
      <div class="filter-controls">
        <div class="filter-item">
          <span class="label">操作员：</span>
          <el-input 
            v-model="filters.operator" 
            placeholder="操作员姓名..." 
            clearable 
            size="small" 
            style="width: 130px"
          />
        </div>

        <div class="filter-item">
          <span class="label">执行状态：</span>
          <el-select v-model="filters.status" placeholder="全部状态" clearable size="small" style="width: 115px">
            <el-option label="全部状态" value="" />
            <el-option label="成功 (SUCCESS)" value="SUCCESS" />
            <el-option label="失败 (FAILED)" value="FAILED" />
          </el-select>
        </div>

        <div class="filter-item">
          <span class="label">关键字：</span>
          <el-input 
            v-model="filters.keyword" 
            placeholder="设备/点位/寄存器..." 
            clearable 
            size="small" 
            style="width: 165px"
          />
        </div>

        <el-button type="primary" size="small" @click="fetchLogs">
          查询过滤
        </el-button>
        <el-button size="small" @click="resetFilters">
          重置
        </el-button>
      </div>

      <div class="right-actions">
        <div class="ws-status-badge" :class="{ connected: store.wsConnected }">
          <span class="ws-pulse"></span>
          <span>{{ store.wsConnected ? 'WS 实时同步' : 'WS 连接中...' }}</span>
        </div>

        <el-button type="success" plain size="small" @click="exportCSV">
          <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
            <polyline points="7 10 12 15 17 10"></polyline>
            <line x1="12" y1="15" x2="12" y2="3"></line>
          </svg>
          导出 CSV
        </el-button>

        <el-button v-if="store.isAdmin" type="danger" plain size="small" @click="handleClearLogs">
          清空日志
        </el-button>
      </div>
    </div>

    <!-- Logs Table Card -->
    <div class="logs-card industrial-card">
      <el-table 
        :data="filteredLogs" 
        stripe 
        style="width: 100%" 
        height="calc(100vh - 185px)"
        :row-class-name="tableRowClassName"
      >
        <el-table-column prop="timestamp" label="操作时间" width="118">
          <template #default="{ row }">
            <div class="time-cell font-mono">
              <span>{{ formatDatePart(row.timestamp) }}</span>
              <span class="time-sub">{{ formatTimePart(row.timestamp) }}</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="operator" label="操作员" width="110" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="operator-cell">
              <span class="font-semibold text-ellipsis">{{ parseOperatorDisplay(row.operator).name }}</span>
              <span v-if="parseOperatorDisplay(row.operator).role" class="operator-role text-ellipsis">
                {{ parseOperatorDisplay(row.operator).role }}
              </span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="目标设备与网关" min-width="245" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="target-dev-cell">
              <span class="font-semibold text-ellipsis">{{ row.deviceName }} (#{{ row.slaveId }})</span>
              <span class="gw-sub text-muted font-mono text-ellipsis">
                {{ row.gatewayName }} <span class="gw-ip-text">({{ row.gatewayIp || getGatewayIp(row.gatewayId) || '-' }})</span>
              </span>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="控制点位 / 寄存器" width="165" show-overflow-tooltip>
          <template #default="{ row }">
            <div class="point-cell">
              <span class="text-cyan font-semibold text-ellipsis">{{ row.pointName }}</span>
              <span class="addr-sub font-mono text-muted">Addr: {{ row.address }} (FC 0{{ row.functionCode }})</span>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="previousValue" label="原始值" width="84" align="center">
          <template #default="{ row }">
            <span class="font-mono text-muted-val nowrap-cell" v-if="row.previousValue !== null && row.previousValue !== undefined">
              {{ formatLogVal(row.previousValue) }}
            </span>
            <span v-else class="text-muted font-mono">-</span>
          </template>
        </el-table-column>

        <el-table-column prop="value" label="写入值" width="84" align="center">
          <template #default="{ row }">
            <span class="font-mono font-bold text-amber nowrap-cell">{{ formatLogVal(row.value) }}</span>
          </template>
        </el-table-column>

        <el-table-column prop="readbackValue" label="回读值" width="84" align="center">
          <template #default="{ row }">
            <span class="font-mono text-emerald nowrap-cell" v-if="row.readbackValue !== null && row.readbackValue !== undefined">
              {{ formatLogVal(row.readbackValue) }}
            </span>
            <span v-else class="text-muted font-mono">-</span>
          </template>
        </el-table-column>

        <el-table-column prop="executionTimeMs" label="耗时" width="78" align="center">
          <template #default="{ row }">
            <span class="font-mono text-xs nowrap-cell" v-if="row.executionTimeMs !== undefined">{{ row.executionTimeMs }}ms</span>
            <span v-else>-</span>
          </template>
        </el-table-column>

        <el-table-column prop="status" label="状态" width="76" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === 'SUCCESS' ? 'success' : 'danger'" size="small">
              {{ row.status === 'SUCCESS' ? '成功' : '失败' }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column prop="errorMsg" label="校验详情 / 错误日志" min-width="225" show-overflow-tooltip>
          <template #default="{ row }">
            <span v-if="row.errorMsg" class="error-text font-mono">{{ row.errorMsg }}</span>
            <span v-else-if="row.status === 'SUCCESS'" class="success-text">物理状态回读匹配，总线应答正常</span>
            <span v-else class="text-muted">-</span>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue';
import { useAppStore } from '../stores/appStore';
import { AuditLog } from '../types';
import * as api from '../api';
import { ElMessage, ElMessageBox } from 'element-plus';

const store = useAppStore();

const filters = reactive({
  operator: '',
  status: '',
  keyword: ''
});

const logs = ref<AuditLog[]>([]);

const fetchLogs = async () => {
  try {
    const data = await api.getAuditLogs({
      operator: filters.operator || undefined,
      status: filters.status || undefined,
      keyword: filters.keyword || undefined,
      limit: 300
    });
    logs.value = data;
  } catch (e: any) {
    ElMessage.error('加载日志失败: ' + e.message);
  }
};

const resetFilters = () => {
  filters.operator = '';
  filters.status = '';
  filters.keyword = '';
  fetchLogs();
};

const getGatewayIp = (gwId: string) => {
  const gw = store.deviceTree.find(g => g.id === gwId);
  if (gw) {
    return `${gw.ip}:${gw.port || 9502}`;
  }
  return '';
};

const filteredLogs = computed(() => {
  const hasFilter = Boolean(filters.operator || filters.status || filters.keyword);
  const combined = hasFilter
    ? logs.value
    : [...store.auditLogs, ...logs.value];

  const seen = new Set<number>();
  const deduped: AuditLog[] = [];
  for (const item of combined) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    deduped.push(item);
  }
  return deduped.sort((a, b) => b.id - a.id);
});

const getRoleLabel = (role?: string) => {
  switch (role) {
    case 'ADMIN': return '系统管理员';
    case 'OPERATOR': return '现场操作员';
    case 'AUDITOR': return '安全审计员';
    case 'VIEWER': return '只读观察员';
    default: return role || '';
  }
};

const parseOperatorDisplay = (operator: string): { name: string; role: string } => {
  if (!operator) return { name: '-', role: '' };
  const matched = store.users.find(u => u.username === operator || u.name === operator);
  const rawName = matched?.name || operator;
  const bracketMatch = rawName.match(/^(.+?)\s*[（(]([^）)]+)[）)]$/);
  const cleanName = bracketMatch ? bracketMatch[1].trim() : rawName;
  const roleText = matched?.role ? getRoleLabel(matched.role) : (bracketMatch ? bracketMatch[2].trim() : '');
  // 若姓名与角色完全相同（如“系统管理员”），第二行保留括号标识或省略重复
  if (roleText === cleanName) {
    return { name: cleanName, role: bracketMatch ? bracketMatch[2].trim() : '' };
  }
  return { name: cleanName, role: roleText };
};

const formatOperator = (operator: string) => {
  if (!operator) return '-';
  const matched = store.users.find(u => u.username === operator);
  return matched?.name || operator;
};

const formatDatePart = (ts: string) => {
  if (!ts) return '-';
  const d = new Date(ts);
  return d.toLocaleDateString('zh-CN');
};

const formatTimePart = (ts: string) => {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString('zh-CN', { hour12: false });
};

const formatLogVal = (val: any) => {
  if (typeof val === 'boolean') {
    return val ? 'ON (1)' : 'OFF (0)';
  }
  return val;
};

const tableRowClassName = ({ row }: { row: AuditLog }) => {
  if (row.isNew) return 'highlight-new-row';
  return '';
};

// Export to CSV
const exportCSV = () => {
  if (filteredLogs.value.length === 0) {
    ElMessage.warning('暂无可导出的操作日志');
    return;
  }

  const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;

  const headers = ['ID', '时间', '操作员', '网关', '网关IP地址', '设备名称', '从站ID', '点位名称', '点位Key', '功能码', '寄存器地址', '修改前原始值', '本次下发值', '闭环回读值', '耗时(ms)', '状态', '错误信息'];
  const rows = filteredLogs.value.map(l => [
    l.id,
    escapeCsv(l.timestamp),
    escapeCsv(formatOperator(l.operator)),
    escapeCsv(l.gatewayName),
    escapeCsv(l.gatewayIp || getGatewayIp(l.gatewayId) || ''),
    escapeCsv(l.deviceName),
    l.slaveId,
    escapeCsv(l.pointName),
    escapeCsv(l.pointKey),
    l.functionCode,
    l.address,
    typeof l.previousValue === 'boolean' ? (l.previousValue ? 1 : 0) : (l.previousValue ?? ''),
    typeof l.value === 'boolean' ? (l.value ? 1 : 0) : l.value,
    typeof l.readbackValue === 'boolean' ? (l.readbackValue ? 1 : 0) : (l.readbackValue ?? ''),
    l.executionTimeMs ?? '',
    escapeCsv(l.status),
    escapeCsv(l.errorMsg || '')
  ]);

  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `Modbus_Audit_Logs_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  ElMessage.success('已导出 CSV 审计日志');
};

const handleClearLogs = () => {
  ElMessageBox.confirm('确定清空所有操作与审计日志吗？此操作不可逆！', '高危操作确认', { type: 'warning' }).then(async () => {
    try {
      await api.clearAuditLogs();
      store.auditLogs = [];
      logs.value = [];
      ElMessage.success('审计日志已全部清空');
    } catch (e: any) {
      ElMessage.error('清空日志失败: ' + e.message);
    }
  });
};

onMounted(() => {
  fetchLogs();
});
</script>

<style scoped>
.logs-view-container {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.filter-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 20px;
  flex-wrap: wrap;
  gap: 12px;
}

.filter-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.filter-item {
  display: flex;
  align-items: center;
  gap: 6px;
}

.filter-item .label {
  font-size: 13px;
  color: var(--text-muted);
}

.right-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.ws-status-badge {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  background: rgba(244, 63, 94, 0.15);
  border: 1px solid rgba(244, 63, 94, 0.3);
  border-radius: 20px;
  font-size: 12px;
  color: #fb7185;
}

.ws-status-badge.connected {
  background: rgba(16, 185, 129, 0.15);
  border-color: rgba(16, 185, 129, 0.3);
  color: #34d399;
}

.ws-pulse {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: currentColor;
  box-shadow: 0 0 8px currentColor;
}

.icon-sm {
  width: 14px;
  height: 14px;
  margin-right: 4px;
}

.logs-card {
  padding: 16px;
}

.time-cell {
  display: flex;
  flex-direction: column;
  font-size: 12px;
  line-height: 1.35;
}

.time-sub {
  color: #cbd5e1;
}

.operator-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.operator-role {
  font-size: 11px;
  color: #94a3b8;
}

.target-dev-cell, .point-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.text-ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nowrap-cell {
  white-space: nowrap;
}

.gw-sub, .addr-sub {
  font-size: 11px;
}

.text-cyan {
  color: var(--accent-cyan);
}

.text-emerald {
  color: #34d399;
}

.text-amber {
  color: #fbbf24;
}

.text-muted-val {
  color: #94a3b8;
}

.gw-ip-text {
  color: #38bdf8;
}

.text-muted {
  color: var(--text-muted);
}

.error-text {
  color: var(--accent-rose);
  font-size: 12px;
}

.success-text {
  color: #10b981;
  font-size: 12px;
}

:deep(.highlight-new-row) {
  animation: flashNew 2s ease-out;
}

@keyframes flashNew {
  0% {
    background-color: rgba(6, 182, 212, 0.3) !important;
  }
  100% {
    background-color: transparent !important;
  }
}
</style>
