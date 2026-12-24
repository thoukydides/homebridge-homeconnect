// Homebridge plugin for Home Connect home appliances
// Copyright © 2021-2026 Alexander Thoukydides

import { Service } from 'homebridge';

import { setImmediate as setImmediateP } from 'timers/promises';

import { ApplianceBase } from './appliance-generic.js';
import { Constructor } from './utils.js';
import { SettingKey } from './api-value.js';

// Add mode switches to an accessory
export function HasModes<TBase extends Constructor<ApplianceBase>>(Base: TBase, prefix = 'mode') {
    return class HasModes extends Base {

        // Accessory services
        readonly modeService: Partial<Record<SettingKey, Service>> = {};

        // Mode settings that may be supported by the appliance
        readonly modes: Partial<Record<SettingKey, string>> = {};

        // Mixin constructor
        constructor(...args: any[]) {
            super(...args as ConstructorParameters<TBase>);

            // Continue initialisation asynchronously
            this.asyncInitialise('Modes', this.initHasModes());
        }

        // Asynchronous initialisation
        async initHasModes(): Promise<void> {
            // Wait for synchronous initialisation to finish
            await setImmediateP();

            // Check which settings are supported to add appropriate services
            const allSettings = await this.getCached('settings', () => this.device.getSettings());

            // Add services for each mode setting
            for (const key of allSettings.map(s => s.key)) {
                const modeName = this.modes[key];
                if (modeName && this.hasOptionalFeature('Switch', modeName, 'Settings')) {
                    this.modeService[key] = this.addModeSwitch(key, modeName);
                }
            }
        }

        // Define a mode setting that may be supported by the appliance
        hasMode(settingKey: SettingKey, name: string): void {
            this.modes[settingKey] = name;
        }

        // Add a switch for a mode setting
        addModeSwitch(key: SettingKey, name: string): Service {
            // Add a switch service for this mode setting
            const service = this.makeService(this.Service.Switch, 3, name, `${prefix} ${name}`);
            const onCharacteristic = service.getCharacteristic(this.Characteristic.On);

            // Update from HomeKit to Home Connect
            this.onSetBoolean(onCharacteristic, async value => {
                this.log.info(`SET ${name} ${value ? 'on' : 'off'}`);
                await this.device.setSetting(key, value);
            });

            // Update from Home Connect to HomeKit
            this.device.on(key, enabled => {
                this.log.info(`${name} ${enabled ? 'on' : 'off'}`);
                onCharacteristic.updateValue(enabled);
            });
            return service;
        }
    };
}