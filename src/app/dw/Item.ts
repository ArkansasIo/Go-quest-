import { Utils } from 'gtp';
import { RoamingState } from './RoamingState';
import { Sellable } from './Sellable';

type UseItemFunction = (state: RoamingState) => boolean;

interface ItemArgs {
    baseCost: number;
    use: UseItemFunction;
    /**
     * Higher prices in remote shops: from the given shop tier on, the item costs `price`.
     * Ordered by ascending `fromTier`.
     */
    tierPrices?: { fromTier: number; price: number }[];
}

export class Item implements Sellable {

    name: string;
    displayName: string;
    baseCost: number;
    private readonly useFunc: UseItemFunction;
    private readonly tierPrices: { fromTier: number; price: number }[];

    constructor(name: string, args: ItemArgs) {
        this.name = name;
        this.displayName = name;
        this.baseCost = args.baseCost || 0;
        this.useFunc = args.use;
        this.tierPrices = args.tierPrices ?? [];
    }

    /** What a shop of the given tier asks for this item; `baseCost` when no tier is known. */
    priceAt(tier?: number): number {
        let price = this.baseCost;
        if (tier !== undefined) {
            for (const t of this.tierPrices) {
                if (tier >= t.fromTier) {
                    price = t.price;
                }
            }
        }
        return price;
    }

    use(state: RoamingState): boolean {
        return this.useFunc(state);
    }

    toString() {
        return '[Item: ' +
            'name=' + this.name +
            ']';
    }
}

export const HERB: Item = new Item('Herb', {
    baseCost: 24,
    use: (state: RoamingState) => {
        const hpRecovered = Utils.randomInt(23, 31);
        state.showOneLineConversation(false, '\\w{hero.name} used the Herb.');
        state.game.hero.incHp(hpRecovered);
        return true;
    },
});

export const KEY: Item = new Item('Magic Key', {
    baseCost: 53,
    // keys cost more in the remote cities (Silverhaven and Last Light Camp) than in Barrowgate
    tierPrices: [ { fromTier: 11, price: 83 } ],
    use: (state: RoamingState) => {
        return state.openDoor();
    },
});

export const TORCH: Item = new Item('Torch', {
    baseCost: 8,
    use: (state: RoamingState) => {
        if (state.game.getMap().getProperty('requiresTorch', false)) {
            return state.game.setUsingTorch(true);
        }
        state.showOneLineConversation(false, 'A torch can be used only in dark places.');
        return false;
    },
});

export const GREATER_HERB: Item = new Item('Greater Herb', {
    baseCost: 120,
    use: (state: RoamingState) => {
        state.showOneLineConversation(false, '\\w{hero.name} used the Greater Herb.');
        state.game.hero.incHp(Utils.randomInt(70, 91));
        return true;
    },
});

export const ELIXIR: Item = new Item('Elixir', {
    baseCost: 600,
    use: (state: RoamingState) => {
        state.showOneLineConversation(false, '\\w{hero.name} drank the Elixir. Body and spirit are restored!');
        state.game.hero.replenishHealthAndMagic();
        return true;
    },
});

export const HOMEWARD_FEATHER: Item = new Item('Homeward Feather', {
    baseCost: 70,
    use: (state: RoamingState) => state.goHomeward('\\w{hero.name} threw the Homeward Feather into the air.'),
});

export const WARD_OIL: Item = new Item('Ward Oil', {
    baseCost: 38,
    use: (state: RoamingState) => {
        state.game.setWardSteps(128);
        state.showOneLineConversation(false, '\\w{hero.name} anointed the lantern with Ward Oil. Weak monsters will keep away.');
        return true;
    },
});

export const LANTERN_OIL: Item = new Item('Lantern Oil', {
    baseCost: 30,
    use: (state: RoamingState) => {
        if (state.game.getMap().getProperty('requiresTorch', false)) {
            state.game.setGlowSteps(200);
            state.showOneLineConversation(false, 'The lantern flares bright and wide!');
            return true;
        }
        state.showOneLineConversation(false, 'Lantern Oil is best used in dark places.');
        return false;
    },
});

const ITEMS: Item[] = [ HERB, KEY, TORCH, GREATER_HERB, ELIXIR, HOMEWARD_FEATHER, WARD_OIL, LANTERN_OIL ];

export const ALL_ITEMS = ITEMS;

export const getItemByName = (name: string): Item | undefined => {
    return ITEMS.find((item) => name === item.name);
};
