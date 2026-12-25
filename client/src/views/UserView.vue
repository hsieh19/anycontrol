<template>
  <div class="user-view-container">
    <!-- Users Table Card -->
    <div class="users-card industrial-card">
      <div class="card-toolbar">
        <div class="toolbar-left">
          <span class="font-semibold text-white">用户列表与权限配置</span>
          <span class="text-muted text-xs">共 {{ users.length }} 个账号</span>
        </div>
      </div>

      <el-table :data="users" stripe style="width: 100%">
        <el-table-column prop="name" label="姓名 / 账号" min-width="180">
          <template #default="{ row }">
            <div class="user-name-cell">
              <div class="user-avatar" :class="`role-${row.role.toLowerCase()}`">
                {{ row.name.charAt(0) }}
              </div>
              <div class="user-text">
                <span class="font-semibold">{{ row.name }}</span>
                <span class="username font-mono">@{{ row.username }}</span>
              </div>
            </div>
          </template>
        </el-table-column>

        <el-table-column prop="role" label="角色身份" width="160">
          <template #default="{ row }">
            <el-tag :type="getRoleTagType(row.role)">
              {{ getRoleName(row.role) }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column label="可访问的控制设备权限" min-width="260">
          <template #default="{ row }">
            <template v-if="row.role === 'ADMIN'">
              <el-tag size="small" type="success">全部设备 (无限制)</el-tag>
            </template>
            <template v-else-if="row.allowedDeviceIds && row.allowedDeviceIds.length > 0">
              <div class="device-tags">
                <el-tag 
                  v-for="devId in row.allowedDeviceIds" 
                  :key="devId" 
                  size="small" 
                  type="info"
                >
                  {{ getDeviceName(devId) }}
                </el-tag>
              </div>
            </template>
            <template v-else>
              <span class="text-muted text-xs">暂无授权设备</span>
            </template>
          </template>
        </el-table-column>

        <el-table-column prop="status" label="账号状态" width="120">
          <template #default="{ row }">
            <el-tag size="small" :type="row.status === 'ACTIVE' ? 'success' : 'danger'">
              {{ row.status === 'ACTIVE' ? '正常启用' : '已冻结' }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column v-if="store.isAdmin" label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button size="small" type="primary" link @click="openUserDialog(row)">编辑授权</el-button>
            <el-button 
              v-if="row.id !== store.currentUser.id" 
              size="small" 
              type="danger" 
              link 
              @click="handleDeleteUser(row)"
            >
              删除
            </el-button>
            <span v-else class="text-muted text-xs" style="margin-left: 8px;">(当前登录)</span>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <!-- User Edit Dialog -->
    <el-dialog
      v-model="userDialogVisible"
      :title="editingUser.id ? '编辑用户与权限' : '新增用户账号'"
      width="740px"
    >
      <el-form label-width="120px">
        <el-form-item label="登录用户名" required>
          <el-input v-model="editingUser.username" placeholder="例如: operator_01" />
        </el-form-item>
        <el-form-item label="真实姓名" required>
          <el-input v-model="editingUser.name" placeholder="例如: 李工 (动力站操作员)" />
        </el-form-item>
        <el-form-item :label="editingUser.id ? '重置密码' : '登录密码'">
          <el-input
            v-model="editingUser.password"
            type="password"
            show-password
            autocomplete="new-password"
            :placeholder="editingUser.id ? '留空则保持原密码不变' : '留空将使用默认初始密码 admin123'"
          />
        </el-form-item>
        <el-form-item label="角色权限" required>
          <el-select v-model="editingUser.role" style="width: 100%">
            <el-option label="系统管理员 (ADMIN - 拥有全部权限)" value="ADMIN" />
            <el-option label="现场操作员 (OPERATOR - 允许下发已授权设备)" value="OPERATOR" />
            <el-option label="安全审计员 (AUDITOR - 审计日志分析与监督)" value="AUDITOR" />
            <el-option label="只读观察员 (VIEWER - 仅允许查看状态)" value="VIEWER" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="editingUser.role !== 'ADMIN'" label="可控制设备">
          <div class="auth-split-picker">
            <!-- 左侧：ALL 与分组授权 -->
            <div class="auth-group-col">
              <div class="auth-col-head">
                <span>分组授权</span>
                <span class="auth-head-count font-mono">{{ selectedDeviceCount }}/{{ allDevices.length }}</span>
              </div>
              <div class="auth-group-list">
                <!-- ALL 全量授权 -->
                <div
                  class="auth-group-row is-all-row"
                  :class="{ active: activeAuthGroup === '__ALL__' }"
                  @click="activeAuthGroup = '__ALL__'"
                >
                  <el-checkbox
                    :model-value="isAllChecked"
                    :indeterminate="isAllIndeterminate"
                    @click.stop
                    @change="(val: any) => toggleAllDevices(Boolean(val))"
                  />
                  <span class="auth-group-name font-semibold">ALL (全部设备)</span>
                  <span class="auth-badge font-mono">{{ selectedDeviceCount }}/{{ allDevices.length }}</span>
                </div>

                <!-- 各分组 -->
                <div
                  v-for="grp in authGroups"
                  :key="grp.groupName"
                  class="auth-group-row"
                  :class="{ active: activeAuthGroup === grp.groupName }"
                  @click="activeAuthGroup = grp.groupName"
                >
                  <el-checkbox
                    :model-value="isGroupAllChecked(grp.deviceIds)"
                    :indeterminate="isGroupIndeterminate(grp.deviceIds)"
                    :disabled="grp.deviceIds.length === 0"
                    @click.stop
                    @change="(val: any) => toggleDeviceBatch(grp.deviceIds, Boolean(val))"
                  />
                  <span class="auth-group-name" :title="grp.groupName">{{ grp.groupName }}</span>
                  <span class="auth-badge font-mono">{{ countSelected(grp.deviceIds) }}/{{ grp.deviceIds.length }}</span>
                </div>
              </div>
            </div>

            <!-- 右侧：当前分组下的网关与从站设备授权 -->
            <div class="auth-device-col">
              <div class="auth-col-head">
                <span>{{ activeAuthGroup === '__ALL__' ? '全部网关与受控设备' : `${activeAuthGroup} · 网关与设备` }}</span>
                <span class="auth-head-count font-mono">{{ activeGroupGateways.length }} 台网关</span>
              </div>

              <div class="auth-gw-list">
                <div v-for="gw in activeGroupGateways" :key="gw.id" class="auth-gw-block">
                  <div class="auth-gw-header">
                    <el-checkbox
                      :model-value="isGroupAllChecked(gw.deviceIds)"
                      :indeterminate="isGroupIndeterminate(gw.deviceIds)"
                      :disabled="gw.deviceIds.length === 0"
                      @change="(val: any) => toggleDeviceBatch(gw.deviceIds, Boolean(val))"
                    >
                      <span class="auth-gw-title">{{ gw.name }}</span>
                      <span class="auth-gw-ip font-mono">{{ gw.ip }}</span>
                    </el-checkbox>
                    <span class="auth-badge font-mono">{{ countSelected(gw.deviceIds) }}/{{ gw.deviceIds.length }}</span>
                  </div>

                  <div v-if="gw.devices.length > 0" class="auth-dev-items">
                    <div v-for="dev in gw.devices" :key="dev.id" class="auth-dev-row">
                      <el-checkbox
                        :model-value="isDeviceSelected(dev.id)"
                        @change="(val: any) => toggleSingleDevice(dev.id, Boolean(val))"
                      >
                        <span class="auth-dev-name">{{ dev.name }}</span>
                        <span class="auth-dev-slave font-mono">Slave #{{ dev.slaveId }}</span>
                      </el-checkbox>
                    </div>
                  </div>
                  <div v-else class="auth-dev-empty">该网关下暂无受控设备</div>
                </div>

                <div v-if="activeGroupGateways.length === 0" class="auth-dev-empty">
                  当前分组下暂无网关设备
                </div>
              </div>
            </div>
          </div>
        </el-form-item>
        <el-form-item label="账号状态">
          <el-radio-group v-model="editingUser.status">
            <el-radio value="ACTIVE">正常启用</el-radio>
            <el-radio value="DISABLED">暂停冻结</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="userDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="savingUser" @click="saveUserForm">保存用户配置</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted } from 'vue';
import { useAppStore } from '../stores/appStore';
import { User, ControlledDevice, Gateway, UserRole } from '../types';
import * as api from '../api';
import { ElMessage, ElMessageBox } from 'element-plus';

const store = useAppStore();

// 监听顶栏 "+ 新增用户账号" 触发事件
watch(() => store.openAddUserEvent, () => {
  openUserDialog();
});

const users = ref<User[]>([]);
const allDevices = ref<ControlledDevice[]>([]);
const allGateways = ref<Gateway[]>([]);
const activeAuthGroup = ref<string>('__ALL__');

// 按分组构建授权树（复用全局分组顺序）
const authGroups = computed(() => {
  const map = new Map<string, Gateway[]>();
  for (const gw of allGateways.value) {
    const key = gw.groupName?.trim() || '未分组';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(gw);
  }
  const sortedNames = store.sortGroupNames(Array.from(map.keys()));
  return sortedNames.map((groupName) => {
    const gws = map.get(groupName) || [];
    const gwIds = new Set(gws.map((g) => g.id));
    const deviceIds = allDevices.value.filter((d) => gwIds.has(d.gatewayId)).map((d) => d.id);
    return { groupName, gateways: gws, deviceIds };
  });
});

// 右侧当前选中分组下的网关及下属从站列表
const activeGroupGateways = computed(() => {
  const targetGws =
    activeAuthGroup.value === '__ALL__'
      ? allGateways.value
      : allGateways.value.filter((gw) => (gw.groupName?.trim() || '未分组') === activeAuthGroup.value);

  return targetGws.map((gw) => {
    const devs = allDevices.value.filter((d) => d.gatewayId === gw.id);
    return {
      ...gw,
      devices: devs,
      deviceIds: devs.map((d) => d.id)
    };
  });
});

const selectedDeviceSet = computed(() => new Set(editingUser.allowedDeviceIds || []));
const selectedDeviceCount = computed(() =>
  allDevices.value.filter((d) => selectedDeviceSet.value.has(d.id)).length
);

const isAllChecked = computed(
  () => allDevices.value.length > 0 && selectedDeviceCount.value === allDevices.value.length
);
const isAllIndeterminate = computed(
  () => selectedDeviceCount.value > 0 && selectedDeviceCount.value < allDevices.value.length
);

const countSelected = (ids: string[]) => ids.filter((id) => selectedDeviceSet.value.has(id)).length;
const isGroupAllChecked = (ids: string[]) => ids.length > 0 && countSelected(ids) === ids.length;
const isGroupIndeterminate = (ids: string[]) => {
  const cnt = countSelected(ids);
  return cnt > 0 && cnt < ids.length;
};
const isDeviceSelected = (devId: string) => selectedDeviceSet.value.has(devId);

const toggleAllDevices = (checked: boolean) => {
  editingUser.allowedDeviceIds = checked ? allDevices.value.map((d) => d.id) : [];
};

const toggleDeviceBatch = (ids: string[], checked: boolean) => {
  const set = new Set(editingUser.allowedDeviceIds || []);
  for (const id of ids) {
    if (checked) set.add(id);
    else set.delete(id);
  }
  editingUser.allowedDeviceIds = Array.from(set);
};

const toggleSingleDevice = (devId: string, checked: boolean) => {
  toggleDeviceBatch([devId], checked);
};

const userDialogVisible = ref(false);
const savingUser = ref(false);
const editingUser = reactive<Partial<User> & { password?: string }>({
  username: '',
  name: '',
  password: '',
  role: 'OPERATOR',
  allowedDeviceIds: [],
  status: 'ACTIVE'
});

const loadData = async () => {
  try {
    const [uList, dList, gList] = await Promise.all([
      api.getUsers(),
      api.getDevices(),
      api.getGateways()
    ]);
    users.value = uList;
    allDevices.value = dList;
    allGateways.value = gList;
    store.users = uList;
  } catch (e: any) {
    ElMessage.error('加载用户数据失败: ' + e.message);
  }
};

const getRoleName = (role: UserRole) => {
  switch (role) {
    case 'ADMIN': return '系统管理员';
    case 'OPERATOR': return '现场操作员';
    case 'AUDITOR': return '安全审计员';
    case 'VIEWER': return '只读观察员';
    default: return role;
  }
};

const getRoleTagType = (role: UserRole) => {
  switch (role) {
    case 'ADMIN': return 'danger';
    case 'OPERATOR': return 'primary';
    case 'AUDITOR': return 'warning';
    case 'VIEWER': return 'info';
    default: return 'info';
  }
};

const getDeviceName = (devId: string) => {
  const d = allDevices.value.find(dev => dev.id === devId);
  return d ? d.name : devId;
};

const getGatewayName = (gwId: string) => {
  const g = allGateways.value.find(gw => gw.id === gwId);
  return g ? g.name : gwId;
};

const openUserDialog = (user?: User) => {
  activeAuthGroup.value = '__ALL__';
  if (user) {
    Object.assign(editingUser, {
      ...user,
      password: '',
      allowedDeviceIds: [...(user.allowedDeviceIds || [])]
    });
  } else {
    Object.assign(editingUser, {
      id: undefined,
      username: '',
      name: '',
      password: '',
      role: 'OPERATOR',
      allowedDeviceIds: [],
      status: 'ACTIVE'
    });
  }
  userDialogVisible.value = true;
};

const saveUserForm = async () => {
  if (!editingUser.username || !editingUser.name) {
    ElMessage.warning('请填写用户名与姓名');
    return;
  }
  savingUser.value = true;
  try {
    const payload: Partial<User> & { password?: string } = { ...editingUser };
    if (!payload.password || !payload.password.trim()) {
      delete payload.password;
    }
    await api.saveUser(payload);
    ElMessage.success('用户信息已保存');
    userDialogVisible.value = false;
    await loadData();
    // Update active user if matching
    if (store.currentUser.id === editingUser.id) {
      const updated = users.value.find(u => u.id === editingUser.id);
      if (updated) store.currentUser = updated;
    }
  } catch (e: any) {
    ElMessage.error(e.response?.data?.message || ('保存用户失败: ' + e.message));
  } finally {
    savingUser.value = false;
  }
};

const handleDeleteUser = (user: User) => {
  const isAdmin = user.role === 'ADMIN';
  const tip = isAdmin 
    ? `确定要删除系统管理员账号 [${user.name} (@${user.username})] 吗？删除后该管理员将永久失去系统控制权限！`
    : `确定删除用户 [${user.name} (@${user.username})] 吗？`;

  ElMessageBox.confirm(tip, '删除账号确认', {
    type: 'warning',
    confirmButtonText: '确认删除',
    cancelButtonText: '取消',
    confirmButtonClass: 'el-button--danger'
  }).then(async () => {
    try {
      const res = await api.deleteUser(user.id);
      ElMessage.success(res.message || '用户账号已成功删除');
      await loadData();
    } catch (e: any) {
      ElMessage.error(e.response?.data?.message || e.message || '删除用户失败');
    }
  });
};

onMounted(() => {
  loadData();
});
</script>

<style scoped>
.user-view-container {
  display: flex;
  flex-direction: column;
}

.users-card {
  padding: 16px 20px;
}

.card-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--border-color);
  margin-bottom: 14px;
}

.toolbar-left {
  display: flex;
  align-items: center;
  gap: 10px;
}

.toolbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.user-name-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.user-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 14px;
  color: #fff;
}

.user-avatar.role-admin {
  background: linear-gradient(135deg, #ef4444, #b91c1c);
}

.user-avatar.role-operator {
  background: linear-gradient(135deg, #3b82f6, #1d4ed8);
}

.user-avatar.role-auditor {
  background: linear-gradient(135deg, #f59e0b, #d97706);
}

.user-avatar.role-viewer {
  background: linear-gradient(135deg, #64748b, #475569);
}

.user-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.username {
  font-size: 11px;
  color: var(--text-muted);
}

.device-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.auth-split-picker {
  display: flex;
  width: 100%;
  height: 290px;
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
  background: #111827;
  overflow: hidden;
}

.auth-group-col {
  width: 205px;
  min-width: 190px;
  border-right: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  background: #0f172a;
}

.auth-device-col {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: #141d2e;
}

.auth-col-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  font-size: 12px;
  font-weight: 600;
  color: #cbd5e1;
  background: rgba(30, 41, 59, 0.75);
  border-bottom: 1px solid var(--border-color);
}

.auth-head-count {
  font-size: 11px;
  color: #38bdf8;
}

.auth-group-list,
.auth-gw-list {
  flex: 1;
  overflow-y: auto;
  padding: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.auth-group-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px;
  border-radius: 5px;
  border: 1px solid transparent;
  cursor: pointer;
  transition: all 0.15s ease;
}

.auth-group-row:hover {
  background: rgba(51, 65, 85, 0.45);
}

.auth-group-row.active {
  background: #173456;
  border-color: rgba(56, 189, 248, 0.45);
}

.auth-group-row.is-all-row {
  border-bottom: 1px dashed rgba(148, 163, 184, 0.2);
  margin-bottom: 2px;
}

.auth-group-name {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: #e2e8f0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.auth-group-row.active .auth-group-name {
  color: #38bdf8;
}

.auth-badge {
  font-size: 10px;
  color: #94a3b8;
  background: rgba(15, 23, 42, 0.7);
  border: 1px solid rgba(148, 163, 184, 0.2);
  padding: 0 5px;
  border-radius: 8px;
  flex-shrink: 0;
}

.auth-gw-block {
  border: 1px solid rgba(51, 65, 85, 0.75);
  border-radius: 6px;
  background: rgba(15, 23, 42, 0.55);
  overflow: hidden;
  margin-bottom: 4px;
}

.auth-gw-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 10px;
  background: rgba(30, 41, 59, 0.65);
  border-bottom: 1px solid rgba(51, 65, 85, 0.5);
}

.auth-gw-title {
  font-size: 12px;
  font-weight: 600;
  color: #f1f5f9;
}

.auth-gw-ip {
  font-size: 11px;
  color: #38bdf8;
  margin-left: 6px;
}

.auth-dev-items {
  padding: 4px 10px 6px 26px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.auth-dev-row {
  line-height: 1.5;
}

.auth-dev-name {
  font-size: 12px;
  color: #e2e8f0;
}

.auth-dev-slave {
  font-size: 11px;
  color: #94a3b8;
  margin-left: 6px;
}

.auth-dev-empty {
  padding: 10px 14px;
  font-size: 12px;
  color: #64748b;
}
</style>
