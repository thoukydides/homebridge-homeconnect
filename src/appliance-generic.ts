// Homebridge plugin for Home Connect home appliances
// Copyright © 2025-2026 Alexander Thoukydides

import { Characteristic, CharacteristicValue, HAPStatus,
         Nullable, PlatformAccessory, Service } from 'homebridge';

import { setImmediate as setImmediateP, setTimeout as setTimeoutP } from 'timers/promises';

import { HasPower } from './has-power.js';
import { PersistCache } from './persist-cache.js';
import { MS, assertIsBoolean, assertIsDefined, assertIsNumber, assertIsString,
         columns, formatList, formatMilliseconds, plural} from './utils.js';
import { detached, logError } from './log-error.js';
import { ApplianceConfig } from './config-types.js';
import { HomeConnectDevice } from './homeconnect-device.js';
import { Serialised, SerialisedOperation, SerialisedOptions, SerialisedValue } from './serialised.js';
import { HomeConnectPlatform } from './platform.js';
import { ConfigSchemaData, SchemaOptionalFeature } from './homebridge-ui/schema-data.js';
import { ServiceNames } from './service-name.js';
import { LoggerLike, PrefixLogger } from './logger.js';

// A HAP Service constructor
type ServiceConstructor = typeof Service & {
    new (displayName?: string, subtype?: string): Service;
    UUID: string;
};

// A typed accessory onSet() handler
export type OnSetHandler<Type> = (value: Type) => unknown;

// Initialisation timeout
const INIT_WARN_FIRST           =      10 * MS; // (10 seconds)
const INIT_WARN_INTERVAL_SHORT  =  5 * 60 * MS; // (5 minutes)
const INIT_WARN_INTERVAL_LONG   = 60 * 60 * MS; // (1 hour)

// A Homebridge accessory for a generic Home Connect home appliance
export class ApplianceBase {

    // Shortcuts to Homebridge API
    readonly Service;
    readonly Characteristic;

    // Configuration for this appliance
    readonly config: ApplianceConfig;
    readonly schema: ConfigSchemaData;
    readonly optionalFeatures: SchemaOptionalFeature[] = [];

    // Persistent cache
    readonly cache:             PersistCache;
    readonly cachedOperation:   Record<string, string> = {};
    readonly cachedPromise = new Map<string, Promise<unknown>>();

    // Asynchronous initialisation tasks
    readonly asyncInitTasks: { name: string; promise: Promise<void> }[] = [];

    // Service naming service
    serviceNames: ServiceNames;

    // Accessory services
    readonly accessoryInformationService: Service;
    readonly obsoleteServices; // (removed after async initialisation)
    priorityServiceCandidate?:  { service: Service, priority: number };

    // Has a HAP status error been returned due to appliance disconnection
    disconnectedHapStatusError = false;

    // Initialise an appliance
    constructor(
        readonly log:           LoggerLike,
        readonly platform:      HomeConnectPlatform,
        readonly device:        HomeConnectDevice,
        readonly accessory:     PlatformAccessory) {
        this.Service        = platform.hb.hap.Service;
        this.Characteristic = platform.hb.hap.Characteristic;

        // Log some basic information about this appliance
        this.log.info(`${device.ha.brand} ${device.ha.type} (E-Nr: ${device.ha.enumber})`);

        // Configuration for this appliance
        assertIsDefined(this.platform.schema);
        this.schema = this.platform.schema;
        this.config = platform.configAppliances[device.ha.haId] ?? {};

        // Initialise the cache for this appliance
        assertIsDefined(platform.persist);
        this.cache = new PersistCache(log, platform.persist, device.ha.haId, platform.configPlugin.language.api);

        // Remove anything created by old plugin versions that is no longer required
        this.cleanupOldVersions();

        // Create a service naming service
        this.serviceNames = new ServiceNames(this);

        // List of restored services to remove if not explicitly added
        this.obsoleteServices = [...accessory.services];

        // Handle the identify request
        accessory.on('identify', detached(this.log, 'Identify', () => this.identify()));

        // Update the accessory name to match the appliance name
        const name = device.ha.name.trim();
        accessory.updateDisplayName(name);

        // Set the Accessory Information service characteristics
        this.accessoryInformationService = this.makeService(this.Service.AccessoryInformation);
        this.accessoryInformationService
            .updateCharacteristic(this.Characteristic.Name,             name)
            .updateCharacteristic(this.Characteristic.Manufacturer,     device.ha.brand)
            .updateCharacteristic(this.Characteristic.Model,            device.ha.enumber)
            .updateCharacteristic(this.Characteristic.SerialNumber,     device.ha.haId)
            .updateCharacteristic(this.Characteristic.FirmwareRevision, '0');

        // Log connection status changes
        device.on('connected', connected => {
            this.log.info(connected ? 'Connected' : 'Disconnected');
        });

        // Wait for asynchronous initialisation to complete
        detached(this.log, 'Async initialisation', () => this.waitAsyncInitialisation())();
    }

    // Add an asynchronous initialisation task
    asyncInitialise(name: string, promise: Promise<void>): void {
        this.asyncInitTasks.push({ name, promise });
    }

    // Wait for asynchronous initialisation to complete
    async waitAsyncInitialisation(): Promise<void> {
        // Wait for synchronous initialisation (subclass constructors) to finish
        await setImmediateP();

        // Summarise the initialisation tasks
        const startTime = Date.now();
        const pendingNames = this.asyncInitTasks.map(task => task.name);
        this.log.debug(`Initialising ${plural(pendingNames.length, 'feature')}: ${formatList(pendingNames)}`);

        // Log any initialisation errors as they occur
        const failedNames: string[] = [];
        const promises = this.asyncInitTasks.map(async task => {
            try {
                await task.promise;
                this.log.debug(`${task.name} ready +${Date.now() - startTime}ms`);
            } catch (err) {
                logError(this.log, `Initialising feature ${task.name}`, err);
                failedNames.push(task.name);
            } finally {
                pendingNames.splice(pendingNames.indexOf(task.name), 1);
            }
        });

        // Wait for asynchronous initialisation to complete
        detached(this.log, 'Initialisation monitor', async () => {
            // One-off message explaining delayed initialisation
            await Promise.race([setTimeoutP(INIT_WARN_FIRST)]);
            if (pendingNames.length) {
                this.log.warn('Appliance initialisation is taking longer than expected;'
                              + ' some functionality will be limited until all features are ready');
            }

            // Periodic reminder message that functionality is still restricted
            while (pendingNames.length) {
                this.log.warn(`Waiting for ${plural(pendingNames.length, 'feature')} to finish initialising: ${formatList(pendingNames)}`);
                const interval = this.platform.configPlugin.experimental?.includes('Quieter Delayed Initialisation')
                    ? INIT_WARN_INTERVAL_LONG : INIT_WARN_INTERVAL_SHORT;
                await Promise.race([setTimeoutP(interval)]);
            }
        })();
        await Promise.allSettled(promises);

        // Summarise the initialisation result
        const initDuration = formatMilliseconds(Date.now() - startTime);
        if (failedNames.length) {
            this.log.error(`Initialisation failed for ${failedNames.length} of ${plural(this.asyncInitTasks.length, 'feature')}`
                           + ` (${initDuration}): ${formatList(failedNames)}`);
        } else {
            this.log.info(`All features successfully initialised in ${initDuration}`);
        }

        // Register onGet handlers for all characteristics
        this.registerDisconnectedOnGet();

        // Delete any obsolete services
        this.cleanupServices();

        // Select a primary service
        this.setPrimaryService();

        // Save the accessory to disk so that name or service changes persist
        this.platform.hb.updatePlatformAccessories([this.accessory]);

        // Update the configuration schema with any optional features
        await this.setOptionalFeatures();
    }

    // Get or add a service
    makeService(serviceConstructor: ServiceConstructor, priority = 0, suffix = '', subtype?: string): Service {
        // Check whether the service already exists
        let service = subtype
                      ? this.accessory.getServiceById(serviceConstructor, subtype)
                      : this.accessory.getService(serviceConstructor);
        if (service) {
            // Remove from the list of obsolete services
            const serviceIndex = this.obsoleteServices.indexOf(service);
            if (serviceIndex !== -1) this.obsoleteServices.splice(serviceIndex, 1);
        } else {
            // Create a new service
            const displayName = this.serviceNames.makeServiceName(suffix, subtype);
            this.log.debug(`Adding new service "${displayName}"`);
            service = this.accessory.addService(serviceConstructor, displayName, subtype);
        }

        // Add a Configured Name characteristic if a custom name was supplied
        if (suffix.length) this.serviceNames.addConfiguredName(service, suffix, subtype);

        // Check whether this is a better candidate for the primary service
        if (!this.priorityServiceCandidate
            || this.priorityServiceCandidate.priority < priority
            || (this.priorityServiceCandidate.priority === priority
                && service.displayName < this.priorityServiceCandidate.service.displayName)) {
            this.priorityServiceCandidate = { service, priority };
        }

        // Return the service
        return service;
    }

    // Select a primary service
    setPrimaryService(): void {
        // Preserve any existing primary service if it is still present
        if ([...this.accessory.services].some(service => service.isPrimaryService)) return;

        // If a priority service has been selected then make it the primary
        this.priorityServiceCandidate?.service.setPrimaryService(true);
    }

    // Check and tidy services after the accessory has been configured
    cleanupServices(): void {
        // Remove any services that were restored from cache but no longer required
        for (const service of this.obsoleteServices) {
            this.log.info(`Removing obsolete service "${service.displayName}"`);
            this.accessory.removeService(service);
        }
    }

    // Tidy-up after earlier versions of this plugin
    cleanupOldVersions(): void {
        // Response cache has been moved from the accessory to node-persist
        delete this.accessory.context.cache;

        // Extra characteristics have previously been on the 'power' Switch
        const powerService =
            this.accessory.getServiceById(this.Service.Switch, 'power');
        if (powerService) {
            const obsoleteCharacteristics = [
                // Moved to the 'active' Switch in version 0.14.0
                this.Characteristic.Active,
                this.Characteristic.StatusActive,
                this.Characteristic.StatusFault,
                this.Characteristic.RemainingDuration,
                // Moved to a new Door service in version 0.25.0
                this.Characteristic.CurrentDoorState,
                this.Characteristic.LockCurrentState
            ];
            const removeCharacteristics = obsoleteCharacteristics
                .filter(c => powerService.testCharacteristic(c))
                .map(c => powerService.getCharacteristic(c));
            if (removeCharacteristics.length) {
                this.log.warn(`Removing ${plural(removeCharacteristics.length, 'characteristic')} from HomeKit Switch`);
                for (const characteristic of removeCharacteristics)
                    powerService.removeCharacteristic(characteristic);
            }
        }
    }

    // The appliance no longer exists so stop updating it
    unregister(): void {
        this.device.stop();
    }

    // Identify this appliance
    async identify(): Promise<void> {
        // Log the current status of this appliance
        if (!PrefixLogger.logApplianceIds) {
            this.log.warn('haId values are being redacted; set the "Log Appliance IDs" debug feature to reveal their full values');
        }
        this.log.info('Identify: ' + this.device.ha.haId);
        const itemDescriptions = Object.values(this.device.items).map(item => this.device.describe(item));
        for (const item of itemDescriptions.sort()) this.log.info(item);
        return Promise.resolve();
    }

    // Check whether an optional feature should be enabled
    hasOptionalFeature(service: string, name: string, group = '', enableByDefault = true): boolean {
        // Add to the list of optional features
        this.optionalFeatures.push({ service, name, group, enableByDefault });

        // Return whether the feature should be enabled
        const enableByConfig = this.config.features?.[name];
        const enabled = enableByConfig ?? enableByDefault;
        this.log.info(`Optional ${group ? `${group} ` : ''}(${service} service) feature "${name}"`
                      + ` ${enabled ? 'enabled' : 'disabled'} by ${enableByConfig === undefined ? 'default' : 'configuration'}`);
        return enabled;
    }

    // Update the configuration schema with any optional features
    async setOptionalFeatures(): Promise<void> {
        // Log a summary of optional features
        const list = (description: string, predicate: (feature: SchemaOptionalFeature) => boolean): void => {
            const matched = this.optionalFeatures.filter(predicate);
            if (matched.length) {
                this.log.info(`${plural(matched.length, 'optional feature')} ${description}:`);
                const sortBy = (feature: SchemaOptionalFeature): string => `${feature.group} - ${feature.name}`;
                const fields = matched.sort((a, b) => sortBy(a).localeCompare(sortBy(b)))
                    .map(feature => [feature.name, feature.group, `(${feature.service} service)`]);
                for (const line of columns(fields)) this.log.info(`    ${line}`);
            }
        };
        const configured = (feature: SchemaOptionalFeature): boolean | undefined => this.config.features?.[feature.name];
        list('disabled by configuration',          feature => configured(feature) === false);
        list('enabled by configuration',           feature => configured(feature) === true);
        list('disabled by default (unconfigured)', feature => configured(feature) === undefined && !feature.enableByDefault);
        list('enabled by default (unconfigured)',  feature => configured(feature) === undefined &&  feature.enableByDefault);

        // Update the configuration schema
        await this.schema.setOptionalFeatures(this.device.ha.haId, this.optionalFeatures);
    }

    // Query the appliance when connected and cache the result
    async getCached<Type>(key: string, operation: () => Promise<Type>): Promise<Type> {
        // Check that the operation matches any other use of the same key
        const previousOperation = this.cachedOperation[key];
        if (previousOperation && previousOperation !== operation.toString()) {
            this.log.error(`Mismatched "${key}" cache operations:`);
            this.log.error(`    ${previousOperation}`);
            this.log.error(`!== ${String(operation)}`);
        }

        // Wait for any previous operation to complete
        await this.cachedPromise.get(key);

        // Perform the cached operation
        try {
            const promise = this.doCachedOperation(key, operation);
            this.cachedPromise.set(key, promise);
            const value = await promise;
            return value;
        } finally {
            this.cachedPromise.delete(key);
        }
    }

    // Perform a cache query with fallback to querying the appliance
    async doCachedOperation<Type>(key: string, operation: () => Promise<Type>): Promise<Type> {
        // Use cached result if possible
        const cacheKey = `Appliance ${key}`;
        const cacheItem = await this.cache.getWithExpiry<Type>(cacheKey);
        if (cacheItem?.valid) return cacheItem.value;

        try {
            // Wait for the appliance to connect and then attempt the operation
            await this.device.waitConnected(true);
            const value = await operation();

            // Success, so cache and return the result
            await this.cache.set(cacheKey, value);
            return value;
        } catch (err) {
            if (cacheItem) {
                // Operation failed, so use the (expired) cache entry
                const message = err instanceof Error ? err.message : String(err);
                this.log.warn(`Using expired cache result: ${message}`);
                return cacheItem.value;
            } else {
                logError(this.log, `Cached operation '${key}'`, err);
                throw(err);
            }
        }
    }

    // Coalesce and serialise operations triggered by multiple characteristics
    makeSerialised<Value extends SerialisedValue, Returns = void>
    (operation: SerialisedOperation<Value, Returns>, defaultValue: Value = undefined as Value):
    (value?: Value) => Promise<Returns> {
        const serialised = new Serialised<Value, Returns>(this.log, operation, defaultValue);
        return (value?: Value) => serialised.trigger(value);
    }

    makeSerialisedObject<Value extends object, Returns = void>
    (operation: SerialisedOperation<Value, Returns>):
    (value?: Value) => Promise<Returns> {
        const options: SerialisedOptions = { reset: true };
        const serialised = new Serialised<Value, Returns>(this.log, operation, {} as Value, options);
        return (value?: Value) => serialised.trigger(value);
    }

    // Register handlers for all characteristics for appliance disconnection
    registerDisconnectedOnGet(): void {
        // No action required if disconnected state should be treated as off
        if (this.platform.configPlugin.experimental?.includes('Disconnected as Off')) {
            this.log.warn('Experimental feature enabled: Disconnection will be treated as Power Off');
            return;
        }

        // Attach onGet handlers to all characteristics
        for (const service of this.accessory.services) {
            for (const characteristic of service.characteristics) {
                characteristic.onGet(() => this.onGet(characteristic));
            }
        }
    }

    // Return error status of onGet handlers when the appliance is disconnected
    onGet(characteristic: Characteristic): Nullable<CharacteristicValue> {
        if (this.device.getItem('connected')) {
            // Return the stored value or status for connected appliances
            if (this.disconnectedHapStatusError) {
                this.log.info('Appliance reconnected: clearing HAP error status');
                this.disconnectedHapStatusError = false;
            }
            return characteristic.value;
        } else {
            // Return HAP status -70402 for disconnected appliances
            if (!this.disconnectedHapStatusError) {
                this.log.warn('Appliance is disconnected: returning HAP error status');
                this.disconnectedHapStatusError = true;
            }
            throw new this.platform.hb.hap.HapStatusError(HAPStatus.SERVICE_COMMUNICATION_FAILURE);
        }
    }

    // Wrap a Homebridge Characteristic.onSet handler
    onSet<Type>(
        assertIsType:   (value: unknown) => asserts value is Type,
        characteristic: Characteristic,
        handler:        OnSetHandler<Type>
    ): Characteristic {
        characteristic.onSet(async (value: CharacteristicValue) => {
            try {
                // Call the handler function
                assertIsType(value);
                await handler(value);
            } catch (err) {
                logError(this.log, `onSet(${JSON.stringify(value)})`, err);
                detached(this.log, 'onSet restore', async () => {
                    await setImmediateP();
                    if (this.device.getItem('connected') || this.platform.configPlugin.experimental?.includes('Disconnected as Off')) {
                        // Clear set error if appliance is connected
                        characteristic.updateValue(characteristic.value);
                    }
                })();

                // Return HAP status -70412 or -70402 depending on connectivity
                throw new this.platform.hb.hap.HapStatusError(this.device.getItem('connected')
                    ? HAPStatus.NOT_ALLOWED_IN_CURRENT_STATE : HAPStatus.SERVICE_COMMUNICATION_FAILURE);
            }
        });
        return characteristic;
    }

    onSetBoolean(...args: [Characteristic, OnSetHandler<boolean>]): Characteristic { return this.onSet(assertIsBoolean, ...args); }
    onSetNumber (...args: [Characteristic, OnSetHandler<number>]):  Characteristic { return this.onSet(assertIsNumber,  ...args); }
    onSetString (...args: [Characteristic, OnSetHandler<string>]):  Characteristic { return this.onSet(assertIsString,  ...args); }
}

//export type ApplianceConstructorArgs = [Logger, HomeConnectPlatform, HomeConnectDevice, PlatformAccessory];
export type ApplianceConstructorArgs = ConstructorParameters<typeof ApplianceBase>;

// All Homebridge appliances have power state
export const ApplianceGeneric = HasPower(ApplianceBase);
