// Driver app: while an order is on its way the driver's location keeps going to the customer, also with the app closed or
// the phone locked (Android shows a notification meanwhile). It stops when the order is delivered, and by itself once no
// order is on its way (e.g. it was closed at the store). Without "Allow all the time" the app shares it only while open.
import { Alert } from "react-native";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { rpc } from "./sb";

const TASK = "skwyd-drive-location";
const isDriver = process.env.EXPO_PUBLIC_SKWYD_APP === "driver";
const onWay = (l: any[]) => l.some(o => o.driverStatus === "picked" && o.status !== "closed");

// defined when the app's code loads, so Android can run it with the app closed
let sent = 0, checked = 0;
if (isDriver) TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  const p = data?.locations?.[data.locations.length - 1];
  if (error || !p) return;
  const now = Date.now();
  if (now - sent >= 15000) { sent = now; await rpc("skwyd_drv_location", { p_lat: p.coords.latitude, p_lng: p.coords.longitude }).catch(() => {}); }
  if (now - checked >= 120000) { checked = now;   // every 2 minutes: still an order on its way?
    try { if (!onWay((await rpc<any[] | null>("skwyd_drv_orders")) || [])) await Location.stopLocationUpdatesAsync(TASK); } catch { /* offline: keep going */ } }
});

// asked once per app start: what the location is used for, before Android's own question (Google Play asks for this)
let asked = false;
const explain = () => new Promise<boolean>(res => Alert.alert("Share your location while delivering",
  "While an order is on its way, SKWYD Driver shares your location with the customer, also when the app is closed or the phone is locked. It stops when the order is delivered.\n\nOn the next screen choose \"Allow all the time\".",
  [{ text: "Not now", style: "cancel", onPress: () => res(false) }, { text: "Continue", onPress: () => res(true) }], { cancelable: true, onDismiss: () => res(false) }));

/** starts sharing in the background; false when it can't (no permission): then the screen shares it while open */
export async function startDrive(): Promise<boolean> {
  if (!isDriver) return false;
  try {
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) return true;
    if ((await Location.getForegroundPermissionsAsync()).status !== "granted") return false;
    let bg = await Location.getBackgroundPermissionsAsync();
    if (bg.status !== "granted") {
      if (asked || !bg.canAskAgain) return false;
      asked = true;
      if (!(await explain())) return false;
      bg = await Location.requestBackgroundPermissionsAsync();
      if (bg.status !== "granted") return false;
    }
    sent = 0; checked = Date.now();
    await Location.startLocationUpdatesAsync(TASK, {
      accuracy: Location.Accuracy.High, timeInterval: 20000, distanceInterval: 30, pausesUpdatesAutomatically: false,
      foregroundService: { notificationTitle: "Delivering an order", notificationBody: "Your location is shared with the customer until the order is delivered.", killServiceOnDestroy: false },
    });
    return true;
  } catch { return false; }
}

export async function stopDrive() {
  try { if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK); } catch { /* not running */ }
}
